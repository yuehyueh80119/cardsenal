// Card data and card images from the official Grand Archive API (api.gatcg.com), served faster:
//
//   GET /cards/<slug>          the card, from our database (the official API takes 3–10 s per card).
//                              Every card is synced in the background once a day; a card that is
//                              missing is fetched on demand, a stale one is served and refreshed.
//   GET /images/<uuid>.webp?w=160|500
//                              an edition image as WebP: 160 px for list thumbnails (~10 KB),
//                              500 px (full size) for the card page. The originals are 500×700 JPEGs
//                              of 90–520 KB. Resized images are kept only in memory; the app keeps
//                              them on disk, and responses may be cached for 30 days.

import sharp from 'sharp';

import type { Db } from './db.ts';
import { t } from './i18n.ts';
import { HttpError } from './validate.ts';

export type CatalogOptions = {
  db: Db;
  /** default https://api.gatcg.com */
  upstream?: string;
  /** for tests */
  fetch?: typeof fetch;
  now?: () => number;
};

export const IMAGE_WIDTHS = [160, 500] as const;

const DAY = 24 * 60 * 60_000;
const CARD_STALE_MS = DAY;
const SYNC_EVERY_MS = DAY;
const IMAGE_CACHE_BYTES = 48 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 20_000;

const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const UUID = /^[A-Za-z0-9]{4,40}$/;

type CardRow = { data: unknown; stale: boolean };

export function createCatalog({ db, upstream = 'https://api.gatcg.com', fetch: fetchFn = fetch, now = Date.now }: CatalogOptions) {
  const inflight = new Map<string, Promise<unknown>>();

  /** Runs fn once per key at a time; callers asking for the same key share the result. */
  function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
    let p = inflight.get(key) as Promise<T> | undefined;
    if (!p) {
      p = fn().finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return p;
  }

  async function get(path: string): Promise<Response> {
    return fetchFn(upstream + path, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  }

  async function saveCards(cards: { slug: string }[]) {
    if (!cards.length) return;
    await db.query(
      `insert into cards (slug, data, fetched_at)
       select x->>'slug', x, to_timestamp($2 / 1000.0) from jsonb_array_elements($1::jsonb) as x
       on conflict (slug) do update set data = excluded.data, fetched_at = excluded.fetched_at`,
      [JSON.stringify(cards), now()],
    );
  }

  /** Fetches one card from the official API and stores it; null when it does not exist. */
  function refreshCard(slug: string) {
    return once(`card:${slug}`, async () => {
      const res = await get(`/cards/${slug}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`upstream ${res.status}`);
      const card = (await res.json()) as { slug: string };
      await saveCards([card]);
      return card;
    });
  }

  async function getCard(slug: string): Promise<unknown> {
    if (!SLUG.test(slug)) throw new HttpError(404, t('找不到這張卡', 'Card not found'));
    const { rows } = await db.query<CardRow>(
      `select data, fetched_at < to_timestamp($2 / 1000.0) as stale from cards where slug = $1`,
      [slug, now() - CARD_STALE_MS],
    );
    const row = rows[0];
    if (row) {
      if (row.stale) refreshCard(slug).catch((err) => console.warn(`card refresh ${slug}:`, err.message));
      return row.data;
    }
    let card: unknown;
    try {
      card = await refreshCard(slug);
    } catch (err) {
      console.warn(`card fetch ${slug}:`, (err as Error).message);
      throw new HttpError(502, t('官方卡片資料庫暫時連不上，請稍後再試', 'The official card database is unreachable. Please try again later.'));
    }
    if (!card) throw new HttpError(404, t('找不到這張卡', 'Card not found'));
    return card;
  }

  /** Copies every card from the official API, 50 per page. */
  function syncAll() {
    return once('sync', async () => {
      const started = now();
      let total = 0;
      for (let page = 1; ; page++) {
        let body: { data: { slug: string }[]; total_pages: number } | undefined;
        for (let attempt = 1; !body; attempt++) {
          try {
            const res = await get(`/cards/search?page=${page}&page_size=50`);
            if (!res.ok) throw new Error(`upstream ${res.status}`);
            body = (await res.json()) as typeof body;
          } catch (err) {
            if (attempt >= 3) throw err;
            await new Promise((r) => setTimeout(r, 2000 * attempt));
          }
        }
        await saveCards(body!.data);
        total += body!.data.length;
        if (page >= body!.total_pages) break;
      }
      console.log(`card sync: ${total} cards in ${Math.round((now() - started) / 1000)} s`);
      return total;
    });
  }

  /** Syncs when the newest stored card is older than a day (or there are none). */
  async function syncIfStale() {
    const { rows } = await db.query<{ stale: boolean }>(
      `select coalesce(max(fetched_at) < to_timestamp($1 / 1000.0), true) as stale from cards`,
      [now() - SYNC_EVERY_MS],
    );
    if (rows[0].stale) return syncAll();
    return 0;
  }

  // ---- images ----------------------------------------------------------------------

  const images = new Map<string, Buffer>(); // insertion order = least recently used first
  let imageBytes = 0;

  function remember(key: string, buf: Buffer) {
    images.set(key, buf);
    imageBytes += buf.length;
    for (const [k, b] of images) {
      if (imageBytes <= IMAGE_CACHE_BYTES) break;
      images.delete(k);
      imageBytes -= b.length;
    }
  }

  async function getImage(uuid: string, width: number): Promise<Buffer> {
    if (!UUID.test(uuid)) throw new HttpError(404, t('找不到這張圖', 'Image not found'));
    if (!(IMAGE_WIDTHS as readonly number[]).includes(width)) throw new HttpError(400, t(`寬度只能是 ${IMAGE_WIDTHS.join(' 或 ')}`, `Width must be ${IMAGE_WIDTHS.join(' or ')}`));
    const key = `${uuid}@${width}`;
    const hit = images.get(key);
    if (hit) {
      images.delete(key); // move to the most recently used end
      images.set(key, hit);
      return hit;
    }
    return once(`image:${key}`, async () => {
      let res: Response;
      try {
        res = await get(`/cards/images/${uuid}.jpg`);
      } catch {
        throw new HttpError(502, t('官方圖片暫時連不上', 'The official image server is unreachable'));
      }
      if (res.status === 404) throw new HttpError(404, t('找不到這張圖', 'Image not found'));
      if (!res.ok) throw new HttpError(502, t('官方圖片暫時連不上', 'The official image server is unreachable'));
      const original = Buffer.from(await res.arrayBuffer());
      const webp = await sharp(original)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: width <= 200 ? 72 : 82, effort: 4 })
        .toBuffer();
      remember(key, webp);
      return webp;
    });
  }

  return { getCard, getImage, syncAll, syncIfStale, SYNC_EVERY_MS };
}

export type Catalog = ReturnType<typeof createCatalog>;
