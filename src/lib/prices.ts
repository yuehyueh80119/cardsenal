// TCGplayer market prices (US dollars) for each card edition.
//
// The app reads a snapshot bundled at build time (src/data/prices.json, written by
// `npm run build-prices` from tcgcsv.com, a daily mirror of TCGplayer). tcgcsv asks apps
// not to call it directly, so refreshing prices means re-running the script — or, once the
// member server exists, having it run the script daily and serve the same JSON.

import { editionFinishes, editionFinishesOf, finishOf, isCollectorEdition, type Finish } from './finish';
import type { IndexEntry } from './match';

type PriceFile = {
  updatedAt: string;
  /** editionUuid → [tcgplayerProductId, normalUsd, foilUsd] */
  p: Record<string, [number, number | null, number | null]>;
  /** editionUuid → [tcgplayerProductId, usd] of the edition's special foil print (Curio) */
  s?: Record<string, [number, number | null]>;
};

const data = require('@/data/prices.json') as PriceFile;

export type Price = {
  productId: number;
  normal: number | null;
  foil: number | null;
};

/** When TCGplayer prices in the bundled snapshot were taken (ISO). */
export const pricesUpdatedAt = data.updatedAt;

export function priceOf(editionUuid: string | undefined): Price | undefined {
  const row = editionUuid ? data.p[editionUuid] : undefined;
  return row ? { productId: row[0], normal: row[1], foil: row[2] } : undefined;
}

/** TCGplayer product of the edition's special foil, when it has its own (Quicksilver doesn't). */
export const specialProductOf = (editionUuid: string | undefined) => (editionUuid ? data.s?.[editionUuid]?.[0] : undefined);

/**
 * The price used for totals: normal print, else foil (some cards only exist in foil). Collector
 * editions (CSR / CUR / CPR, see finish.ts) have one finish, priced foil first.
 */
export function unitPrice(editionUuid: string | undefined): number | null {
  const p = priceOf(editionUuid);
  if (!p) return null;
  return isCollectorEdition(editionUuid) ? (p.foil ?? p.normal) : (p.normal ?? p.foil);
}

/**
 * Price of one copy in a given finish (no fallback: a finish without its own price has none,
 * except a foil-only edition's foil, which may be listed as TCGplayer's normal price).
 */
export function priceFor(editionUuid: string | undefined, finish: Finish): number | null {
  if (finish === 'special') return editionUuid ? (data.s?.[editionUuid]?.[1] ?? null) : null;
  if (finish === 'foil' && !isCollectorEdition(editionUuid)) {
    const p = priceOf(editionUuid);
    // TCGplayer lists some foil-only promos under "Normal": that price is the foil's.
    const foilOnly = !!editionUuid && !editionFinishesOf(editionUuid).includes('normal');
    return (foilOnly ? (p?.foil ?? p?.normal) : p?.foil) ?? null;
  }
  return unitPrice(editionUuid);
}

/** Price of one copy of an inventory or wishlist row. */
export const itemPrice = (item: { key?: string; rarity: string; editionUuid: string; foil?: boolean }) =>
  priceFor(item.editionUuid, finishOf(item));

/** Normal / foil price, as the scan screen's switch picks it. */
export const finishPrice = (editionUuid: string | undefined, foil: boolean | undefined) =>
  priceFor(editionUuid, foil ? 'foil' : 'normal');

/** Cheapest known price in one finish over the card's editions that have it, for "from $x" in lists. */
export function lowestPrice(entry: IndexEntry, finish: Finish = 'normal'): number | null {
  let min: number | null = null;
  for (const e of entry.e) {
    if (!editionFinishes(e).includes(finish)) continue;
    const v = priceFor(e[2], finish);
    if (v != null && (min == null || v < min)) min = v;
  }
  return min;
}

export function formatUsd(v: number | null | undefined): string {
  if (v == null) return '—';
  return v >= 1000 ? `$${Math.round(v).toLocaleString('en-US')}` : `$${v.toFixed(2)}`;
}

export const tcgplayerUrl = (productId: number) => `https://www.tcgplayer.com/product/${productId}`;
