// TCGplayer market prices (US dollars) for each card edition.
//
// The app reads a snapshot bundled at build time (src/data/prices.json, written by
// `npm run build-prices` from tcgcsv.com, a daily mirror of TCGplayer). tcgcsv asks apps
// not to call it directly, so refreshing prices means re-running the script — or, once the
// member server exists, having it run the script daily and serve the same JSON.

import { isCollectorEdition } from './finish';
import type { IndexEntry } from './match';

type PriceFile = {
  updatedAt: string;
  /** editionUuid → [tcgplayerProductId, normalUsd, foilUsd] */
  p: Record<string, [number, number | null, number | null]>;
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

/**
 * The price used for totals: normal print, else foil (some cards only exist in foil). Collector
 * editions (CSR / CUR / CPR, see finish.ts) have one finish, priced foil first.
 */
export function unitPrice(editionUuid: string | undefined): number | null {
  const p = priceOf(editionUuid);
  if (!p) return null;
  return isCollectorEdition(editionUuid) ? (p.foil ?? p.normal) : (p.normal ?? p.foil);
}

/** Price of one copy in a given finish (no fallback: a foil without a foil price has none). */
export function finishPrice(editionUuid: string | undefined, foil: boolean | undefined): number | null {
  if (!foil || isCollectorEdition(editionUuid)) return unitPrice(editionUuid);
  return priceOf(editionUuid)?.foil ?? null;
}

/** Cheapest known 一般 / 閃卡 price over a card's editions, for "from $x" in lists; collector editions are left out. */
export function lowestPrice(entry: IndexEntry, foil = false): number | null {
  let min: number | null = null;
  for (const [, , uuid] of entry.e) {
    if (isCollectorEdition(uuid)) continue;
    const v = finishPrice(uuid, foil);
    if (v != null && (min == null || v < min)) min = v;
  }
  return min;
}

export function formatUsd(v: number | null | undefined): string {
  if (v == null) return '—';
  return v >= 1000 ? `$${Math.round(v).toLocaleString('en-US')}` : `$${v.toFixed(2)}`;
}

export const tcgplayerUrl = (productId: number) => `https://www.tcgplayer.com/product/${productId}`;
