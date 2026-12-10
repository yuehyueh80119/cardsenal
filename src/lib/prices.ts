// TCGplayer market prices (US dollars) for each card edition.
//
// The server refreshes them daily from tcgcsv.com, a mirror of TCGplayer (GET /prices,
// server/src/prices.ts). The app fetches them on launch and when it comes back to the
// foreground (at most hourly), keeps the latest copy on the device, and falls back to the
// snapshot bundled at build time (src/data/prices.json, `npm run build-prices`) until then or
// offline. tcgcsv asks apps not to call it directly, so the app only talks to our server.
// Screens that show prices call usePrices() so they re-render when new prices arrive.

import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { SERVER } from './api';
import { editionFinishes, editionFinishesOf, finishOf, isCollectorEdition, type Finish } from './finish';
import type { IndexEntry } from './match';

type PriceFile = {
  updatedAt: string;
  /** editionUuid → [tcgplayerProductId, normalUsd, foilUsd] */
  p: Record<string, [number, number | null, number | null]>;
  /** editionUuid → [tcgplayerProductId, usd] of the edition's special foil print (Curio) */
  s?: Record<string, [number, number | null]>;
};

const bundled = require('@/data/prices.json') as PriceFile;

const STORAGE_KEY = 'prices';
const ETAG_KEY = 'prices.etag';
const CHECK_EVERY_MS = 60 * 60_000;

const isPriceFile = (v: unknown): v is PriceFile =>
  !!v && typeof v === 'object' && typeof (v as PriceFile).updatedAt === 'string' && !Number.isNaN(Date.parse((v as PriceFile).updatedAt)) && typeof (v as PriceFile).p === 'object';
const newer = (a: PriceFile, b: PriceFile) => Date.parse(a.updatedAt) > Date.parse(b.updatedAt);

// Read on first use rather than at import: on web the store is only readable once the root
// layout has waited for storageReady (see storage-ready.ts).
let data: PriceFile | undefined;
function current(): PriceFile {
  if (!data) {
    data = bundled;
    try {
      const saved: unknown = JSON.parse(Storage.getItemSync(STORAGE_KEY) ?? 'null');
      if (isPriceFile(saved) && newer(saved, bundled)) data = saved;
    } catch {
      // unreadable copy: the bundled prices still work
    }
  }
  return data;
}

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** When the prices in use were taken (ISO). Screens showing prices call this to re-render when they change. */
export const usePrices = () => useSyncExternalStore(subscribe, pricesUpdatedAt);

/** When TCGplayer prices in use were taken (ISO). */
export const pricesUpdatedAt = () => current().updatedAt;

let lastCheck = 0;
let checking: Promise<void> | undefined;

/** Fetches the server's prices when the last check is over an hour old; failures keep the current prices. */
export function refreshPrices(): Promise<void> {
  if (!SERVER || checking || Date.now() - lastCheck < CHECK_EVERY_MS) return checking ?? Promise.resolve();
  checking = (async () => {
    try {
      // The ETag belongs to the saved copy: without it in use, ask for the whole file.
      const etag = current() !== bundled ? Storage.getItemSync(ETAG_KEY) : null;
      const res = await fetch(`${SERVER}/prices`, { headers: etag ? { 'If-None-Match': etag } : {} });
      lastCheck = Date.now();
      if (res.status !== 200) return; // 304: what we have is current
      const file: unknown = await res.json();
      if (!isPriceFile(file) || !newer(file, current())) return;
      await Storage.setItemAsync(STORAGE_KEY, JSON.stringify(file));
      const newEtag = res.headers.get('etag');
      if (newEtag) await Storage.setItemAsync(ETAG_KEY, newEtag);
      data = file;
      listeners.forEach((l) => l());
    } catch {
      // offline or the server is down: try again on the next launch or foreground
    } finally {
      checking = undefined;
    }
  })();
  return checking;
}

export type Price = {
  productId: number;
  normal: number | null;
  foil: number | null;
};

export function priceOf(editionUuid: string | undefined): Price | undefined {
  const row = editionUuid ? current().p[editionUuid] : undefined;
  return row ? { productId: row[0], normal: row[1], foil: row[2] } : undefined;
}

/** TCGplayer product of the edition's special foil, when it has its own (Quicksilver doesn't). */
export const specialProductOf = (editionUuid: string | undefined) => (editionUuid ? current().s?.[editionUuid]?.[0] : undefined);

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
  if (finish === 'special') return editionUuid ? (current().s?.[editionUuid]?.[1] ?? null) : null;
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
