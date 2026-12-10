// TCGplayer prices for every card edition, from tcgcsv.com (a free daily mirror of TCGplayer's
// catalog). The server refreshes them daily (prices.ts); scripts/build-prices.mjs writes the same
// snapshot into the app as src/data/prices.json, the fallback for offline first launches.
// tcgcsv asks apps not to call it from user-facing clients, so only these two ever do.
// No imports, so the root scripts can load this file directly.
//
// TCGplayer groups (sets) don't use the same codes as the official API ("AMB1E" vs "AMB"),
// so each of our set prefixes is mapped to the group where most of its cards are found by
// name + collector number. Inside that group a card is matched by name + number, then rarity.

/** Only the index fields matching needs: name and [prefix, number, uuid, rarity, …, special]. */
type Indexed = { n: string; e: (string | number | undefined)[][] };

/** What the app reads (src/lib/prices.ts). */
export type PriceFile = {
  /** when tcgcsv last refreshed its data (ISO) */
  updatedAt: string;
  /** editionUuid → [tcgplayerProductId, normalUsd, foilUsd] */
  p: Record<string, [number, number | null, number | null]>;
  /** editionUuid → [tcgplayerProductId, usd] of the edition's special foil print (Curio) */
  s: Record<string, [number, number | null]>;
};

export type TcgProduct = { id: number; name: string; num?: string; rar?: string };
export type TcgGroup = { groupId: number; abbr?: string; products: TcgProduct[] };

const RARITY_NAMES: Record<number, string> = {
  1: 'common',
  2: 'uncommon',
  3: 'rare',
  4: 'super rare',
  5: 'ultra rare',
  6: 'promo',
  7: 'collector super rare',
  8: 'collector ultra rare',
  9: 'collector promo',
};

// Special treatments that our editions don't distinguish; only used if nothing else fits.
const VARIANT_TAG = /curio foil|extended art|nationals qualifier/i;

export const normName = (s: string) =>
  String(s)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s*\/\/.*$/, '') // double-faced: "Front // Back"
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');

/** "005B" → "5b", "014" → "14" */
export const normNumber = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/^0+(?=\w)/, '');

type Hit = { groupId: number; product: TcgProduct };

export function matchProducts(index: Indexed[], groups: TcgGroup[]) {
  // name|number → hits
  const byKey = new Map<string, Hit[]>();
  for (const g of groups) {
    for (const p of g.products) {
      if (!p.num) continue; // sealed product
      const key = `${normName(p.name)}|${normNumber(p.num)}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key)!.push({ groupId: g.groupId, product: p });
    }
  }

  // Vote: which group holds most of a prefix's cards?
  const votes = new Map<string, Map<number, number>>();
  for (const card of index) {
    for (const [prefix, number] of card.e) {
      const hits = byKey.get(`${normName(card.n)}|${normNumber(number)}`) ?? [];
      const v = votes.get(String(prefix)) ?? new Map<number, number>();
      votes.set(String(prefix), v);
      for (const gid of new Set(hits.map((h) => h.groupId))) v.set(gid, (v.get(gid) ?? 0) + 1);
    }
  }
  const prefixGroups = new Map<string, number>();
  for (const [prefix, v] of votes) {
    const best = [...v].sort((a, b) => b[1] - a[1])[0];
    if (best) prefixGroups.set(prefix, best[0]);
  }

  const matches = new Map<string, number>();
  const unmatched: { name: string; prefix: string; number: string; rarity: number; candidates: number }[] = [];
  for (const card of index) {
    for (const [prefix, number, uuid, rarity] of card.e) {
      const hits = byKey.get(`${normName(card.n)}|${normNumber(number)}`) ?? [];
      const gid = prefixGroups.get(String(prefix));
      let pool = hits.filter((h) => h.groupId === gid);
      // Not in the set's usual group (e.g. promos split across groups): accept a unique hit elsewhere.
      if (!pool.length && new Set(hits.map((h) => h.groupId)).size === 1) pool = hits;
      const chosen = pick(
        pool.map((h) => h.product),
        Number(rarity),
      );
      if (chosen) matches.set(String(uuid), chosen.id);
      else unmatched.push({ name: card.n, prefix: String(prefix), number: String(number), rarity: Number(rarity), candidates: hits.length });
    }
  }
  return { matches, prefixGroups, unmatched, specials: matchSpecials(index, byKey, prefixGroups) };
}

/**
 * Special foil prints (index field 6, e.g. "Aurora Curio") are separate TCGplayer products tagged
 * "(Interference Curio Foil)" or just "(Curio Foil)". Quicksilver has no product of its own.
 */
function matchSpecials(index: Indexed[], byKey: Map<string, Hit[]>, prefixGroups: Map<string, number>) {
  const specials = new Map<string, number>();
  for (const card of index) {
    for (const [prefix, number, uuid, , , , special] of card.e) {
      if (!special) continue;
      const hits = (byKey.get(`${normName(card.n)}|${normNumber(number)}`) ?? []).filter((h) => /curio foil/i.test(h.product.name));
      const gid = prefixGroups.get(String(prefix));
      const pool = hits.some((h) => h.groupId === gid) ? hits.filter((h) => h.groupId === gid) : hits;
      const named = pool.filter((h) => h.product.name.toLowerCase().includes(`(${String(special).toLowerCase()} foil)`));
      const generic = pool.filter((h) => /\(curio foil\)/i.test(h.product.name));
      const chosen = named.length === 1 ? named[0] : generic.length === 1 ? generic[0] : undefined;
      if (chosen) specials.set(String(uuid), chosen.product.id);
    }
  }
  return specials;
}

function pick(products: TcgProduct[], rarity: number) {
  if (products.length <= 1) return products[0];
  const want = RARITY_NAMES[rarity];
  const plain = products.filter((p) => !VARIANT_TAG.test(p.name));
  const ranked = (plain.length ? plain : products).filter((p) => (p.rar ?? '').toLowerCase() === want);
  if (ranked.length >= 1) return ranked[0];
  return plain.length === 1 ? plain[0] : undefined;
}

// ---- download ----------------------------------------------------------------------------

const TCGCSV = 'https://tcgcsv.com/tcgplayer';
const LAST_UPDATED = 'https://tcgcsv.com/last-updated.txt';
const CATEGORY = 74; // Grand Archive
const HEADERS = { 'User-Agent': 'cardsenal-price-sync/1.0' }; // tcgcsv blocks generic user agents

export type TcgOptions = {
  fetch?: typeof fetch;
  /** pause between requests (tcgcsv throttles fast clients); tests pass 0 */
  delayMs?: number;
  /** called after each set, for the script's progress line */
  progress?: (done: number, total: number) => void;
};

function tcgGet(fetchFn: typeof fetch, delayMs: number) {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return async function get(url: string, { text = false } = {}): Promise<any> {
    for (let attempt = 1; ; attempt++) {
      await sleep(delayMs);
      try {
        const res = await fetchFn(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
        return text ? (await res.text()).trim() : ((await res.json()) as { results: unknown }).results;
      } catch (err) {
        if (attempt >= 3) throw err;
        await sleep(2000 * attempt);
      }
    }
  };
}

/** When tcgcsv last refreshed its data (ISO): one small request, to skip a sync when nothing changed. */
export async function tcgUpdatedAt({ fetch: fetchFn = fetch, delayMs = 150 }: TcgOptions = {}): Promise<string> {
  return new Date(await tcgGet(fetchFn, delayMs)(LAST_UPDATED, { text: true })).toISOString();
}

/** Downloads every Grand Archive set's products and prices (~120 requests) and matches them to the index. */
export async function fetchTcgPrices(index: Indexed[], { fetch: fetchFn = fetch, delayMs = 150, progress }: TcgOptions = {}) {
  const get = tcgGet(fetchFn, delayMs);
  const updatedAt = new Date(await get(LAST_UPDATED, { text: true })).toISOString();
  const groupList = (await get(`${TCGCSV}/${CATEGORY}/groups`)) as { groupId: number; abbreviation?: string }[];
  const groups: TcgGroup[] = [];
  const prices = new Map<number, Record<string, number>>(); // productId → { Normal, Foil }
  for (const [i, g] of groupList.entries()) {
    const products = (await get(`${TCGCSV}/${CATEGORY}/${g.groupId}/products`)) as {
      productId: number;
      name: string;
      extendedData?: { name: string; value: string }[];
    }[];
    groups.push({
      groupId: g.groupId,
      abbr: g.abbreviation,
      products: products.map((p) => ({
        id: p.productId,
        name: p.name,
        num: p.extendedData?.find((e) => e.name === 'Number')?.value,
        rar: p.extendedData?.find((e) => e.name === 'Rarity')?.value,
      })),
    });
    for (const pr of (await get(`${TCGCSV}/${CATEGORY}/${g.groupId}/prices`)) as {
      productId: number;
      subTypeName: string;
      marketPrice: number | null;
      midPrice: number | null;
    }[]) {
      const usd = pr.marketPrice ?? pr.midPrice;
      if (usd == null) continue;
      const row = prices.get(pr.productId) ?? {};
      prices.set(pr.productId, row);
      row[pr.subTypeName] = Math.round(usd * 100) / 100;
    }
    progress?.(i + 1, groupList.length);
  }

  const { matches, unmatched, specials } = matchProducts(index, groups);
  const file: PriceFile = { updatedAt, p: {}, s: {} };
  let priced = 0;
  for (const [uuid, productId] of matches) {
    const { Normal = null, Foil = null } = prices.get(productId) ?? {};
    file.p[uuid] = [productId, Normal, Foil];
    if (Normal != null || Foil != null) priced++;
  }
  for (const [uuid, productId] of specials) {
    const { Normal = null, Foil = null } = prices.get(productId) ?? {};
    file.s[uuid] = [productId, Foil ?? Normal];
  }
  const editions = index.reduce((n, c) => n + c.e.length, 0);
  const specialCount = index.reduce((n, c) => n + c.e.filter((e) => e[6]).length, 0);
  return { file, stats: { editions, matched: matches.size, priced, specialCount, specials: specials.size, unmatched } };
}
