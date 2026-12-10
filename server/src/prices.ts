// TCGplayer prices, refreshed daily and served to the app:
//
//   GET /prices      the price snapshot the app reads (same shape as its bundled
//                    src/data/prices.json), gzipped, with an ETag so an unchanged snapshot costs
//                    a 304; 503 before the first sync. The app falls back to its bundled copy when this fails.
//
// tcgcsv.com refreshes its TCGplayer mirror once a day. Every few hours the server asks it when
// (one small request) and, when that changed, downloads every set's prices (~120 requests) and
// matches them to the card cache (cards table, filled by catalog.ts). One row in price_snapshot.

import { gzipSync } from 'node:zlib';

import { buildIndex, type ApiCard } from './card-index.ts';
import type { Db } from './db.ts';
import { fetchTcgPrices, tcgUpdatedAt, type PriceFile } from './tcg-prices.ts';

export type PricesOptions = {
  db: Db;
  /** for tests: stand-ins for tcg-prices.ts */
  tcgUpdatedAt?: () => Promise<string>;
  fetchTcgPrices?: (index: ReturnType<typeof buildIndex>) => Promise<{ file: PriceFile; stats: { matched: number; priced: number; editions: number } }>;
  now?: () => number;
};

const HOUR = 60 * 60_000;
/** How often to ask tcgcsv whether it has new data. */
const CHECK_EVERY_MS = 6 * HOUR;
/** How long an instance serves its in-memory copy before rereading the row (another instance may have refreshed it). */
const MEMORY_MS = 10 * 60_000;

export type Snapshot = { updatedAt: string; etag: string; json: Buffer; gzip: Buffer };

export function createPrices({ db, tcgUpdatedAt: updatedAtFn = () => tcgUpdatedAt(), fetchTcgPrices: fetchFn = (index) => fetchTcgPrices(index), now = Date.now }: PricesOptions) {
  let memory: { snapshot: Snapshot; readAt: number } | undefined;
  let refreshing: Promise<boolean> | undefined;

  function snapshotOf(updatedAt: string, data: unknown): Snapshot {
    const json = Buffer.from(JSON.stringify(data));
    return { updatedAt, etag: `"${updatedAt}"`, json, gzip: gzipSync(json) };
  }

  /** The current snapshot, or undefined before the first sync. */
  async function get(): Promise<Snapshot | undefined> {
    if (memory && now() - memory.readAt < MEMORY_MS) return memory.snapshot;
    const { rows } = await db.query<{ updated_at: Date }>(`select updated_at from price_snapshot where id = 1`);
    const updatedAt = rows[0]?.updated_at.toISOString();
    if (!updatedAt) return undefined;
    if (memory?.snapshot.updatedAt !== updatedAt) {
      const { rows: data } = await db.query<{ data: unknown }>(`select data from price_snapshot where id = 1`);
      memory = { snapshot: snapshotOf(updatedAt, data[0].data), readAt: now() };
    } else memory.readAt = now();
    return memory.snapshot;
  }

  /** Downloads new prices when tcgcsv has new data; true when the snapshot changed. */
  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      const { rows } = await db.query<{ updated_at: Date }>(`select updated_at from price_snapshot where id = 1`);
      const latest = await updatedAtFn();
      if (rows[0] && rows[0].updated_at.toISOString() === latest) {
        await db.query(`update price_snapshot set checked_at = to_timestamp($1 / 1000.0) where id = 1`, [now()]);
        return false;
      }
      const { rows: cards } = await db.query<{ data: ApiCard }>(`select data from cards`);
      if (!cards.length) return false; // card cache still empty: nothing to match prices to
      const started = now();
      const { file, stats } = await fetchFn(buildIndex(cards.map((c) => c.data)));
      await db.query(
        `insert into price_snapshot (id, data, updated_at, checked_at) values (1, $1, $2, to_timestamp($3 / 1000.0))
         on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at, checked_at = excluded.checked_at`,
        [JSON.stringify(file), file.updatedAt, now()],
      );
      memory = { snapshot: snapshotOf(new Date(file.updatedAt).toISOString(), file), readAt: now() };
      console.log(`price sync: ${stats.matched}/${stats.editions} editions matched, ${stats.priced} priced, data from ${file.updatedAt} (${Math.round((now() - started) / 1000)} s)`);
      return true;
    })().finally(() => (refreshing = undefined));
    return refreshing;
  }

  /** Refreshes when the last check is older than CHECK_EVERY_MS (or there is no snapshot yet). */
  async function refreshIfStale(): Promise<boolean> {
    const { rows } = await db.query<{ stale: boolean }>(
      `select coalesce(max(checked_at) < to_timestamp($1 / 1000.0), true) as stale from price_snapshot`,
      [now() - CHECK_EVERY_MS],
    );
    return rows[0].stale ? refresh() : false;
  }

  return { get, refresh, refreshIfStale };
}

export type Prices = ReturnType<typeof createPrices>;
