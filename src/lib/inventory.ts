// The user's card inventory, wishlist and app settings, kept on the device in a
// SQLite-backed key-value store (expo-sqlite/kv-store). Screens subscribe with the hooks below.

import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { RARITY, type Card } from './api';
import { isCollectorRarity, specialNameOf, type Finish } from './finish';
import type { IndexEntry } from './match';

/** One printed edition of a card: what inventory and wishlist rows point at. */
export type CardRef = {
  /** `${slug}:${editionUuid}`, plus `:foil` for foils or `:special` for special foils — one row per edition and finish (see cardKey) */
  key: string;
  slug: string;
  name: string;
  editionUuid: string;
  /** e.g. "DOA Alter 242" */
  editionLabel: string;
  /** rarity code, e.g. "U" or "CSR" */
  rarity: string;
  /** API image path of the edition, e.g. /cards/images/xxx.jpg */
  image: string;
  /** foil copy (special foils too); missing on rows saved before foils were tracked = normal */
  foil?: boolean;
};

/**
 * Inventory/wishlist key; normal copies keep the original `slug:edition` form. `true` means foil,
 * for callers that only know normal / foil. 簽卡 rows use the plain key (see refFromIndex).
 */
export const cardKey = (slug: string, editionUuid: string, finish: Finish | boolean = false) => {
  const f = finish === true ? 'foil' : finish;
  return `${slug}:${editionUuid}${f === 'foil' ? ':foil' : f === 'special' ? ':special' : ''}`;
};

export type InventoryItem = CardRef & { quantity: number; addedAt: number };
/** `quantity`: copies wanted. Rows saved before it existed have none, which means 1 (see wantedOf). */
export type WishlistItem = CardRef & { quantity?: number; addedAt: number };
export const wantedOf = (item: WishlistItem) => item.quantity ?? 1;

export type Settings = {
  /** show the raw OCR text under scan results */
  showOcrText: boolean;
};

const DEFAULT_SETTINGS: Settings = { showOcrText: false };

function load<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Read on first use rather than at import: on web the store is only readable once the root
// layout has waited for storageReady (see storage-ready.ts).
function createStore<T>(key: string, initial: T) {
  let loaded = false;
  let value = initial;
  const get = () => {
    if (!loaded) {
      value = load(key, initial);
      loaded = true;
    }
    return value;
  };
  const listeners = new Set<() => void>();
  return {
    get,
    set(next: T) {
      loaded = true;
      value = next;
      Storage.setItemSync(key, JSON.stringify(next));
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const inventory = createStore<InventoryItem[]>('inventory.v1', []);
const wishlist = createStore<WishlistItem[]>('wishlist.v1', []);
const settings = createStore<Settings>('settings.v1', DEFAULT_SETTINGS);

export const useInventory = () => useSyncExternalStore(inventory.subscribe, inventory.get);
export const useWishlist = () => useSyncExternalStore(wishlist.subscribe, wishlist.get);
export const useSettings = () => useSyncExternalStore(settings.subscribe, settings.get);

export function updateSettings(patch: Partial<Settings>) {
  settings.set({ ...settings.get(), ...patch });
}

// ---- building CardRefs ----------------------------------------------------

const rarityCode = (r: number) => RARITY[r]?.code ?? String(r);

/**
 * The finish a ref is stored as: 簽卡 editions (CSR / CUR / CPR) always as 簽卡 (plain key, never
 * foil); 特殊閃 only on editions that have a special print, else a plain foil.
 */
function finishFor(rarity: number, editionUuid: string, finish: Finish | boolean): Finish {
  if (isCollectorRarity(rarity)) return 'collector';
  const f = finish === true ? 'foil' : finish === false ? 'normal' : finish;
  return f === 'special' && !specialNameOf(editionUuid) ? 'foil' : f === 'collector' ? 'normal' : f;
}

/** From full API card data; defaults to the card's default edition. */
export function refFromCard(card: Card, editionUuid?: string, finish: Finish | boolean = false): CardRef | undefined {
  const ed =
    card.editions.find((e) => e.uuid === editionUuid) ??
    card.editions.find((e) => e.uuid === card.default_edition) ??
    card.editions[0];
  if (!ed) return undefined;
  const f = finishFor(ed.rarity, ed.uuid, finish);
  return {
    key: cardKey(card.slug, ed.uuid, f),
    slug: card.slug,
    name: card.name,
    editionUuid: ed.uuid,
    editionLabel: `${ed.set.prefix} ${ed.collector_number}`,
    rarity: rarityCode(ed.rarity),
    image: ed.image,
    foil: f === 'foil' || f === 'special',
  };
}

/** From the built-in card index (works offline); defaults to the card's default edition. */
export function refFromIndex(entry: IndexEntry, editionUuid?: string, finish: Finish | boolean = false): CardRef | undefined {
  const ed = entry.e.find((e) => e[2] === editionUuid) ?? entry.e.find((e) => e[2] === entry.d) ?? entry.e[0];
  if (!ed) return undefined;
  const [prefix, number, uuid, rarity] = ed;
  const f = finishFor(rarity, uuid, finish);
  return {
    key: cardKey(entry.s, uuid, f),
    slug: entry.s,
    name: entry.n,
    editionUuid: uuid,
    editionLabel: `${prefix} ${number}`,
    rarity: rarityCode(rarity),
    // Checked for every card by scripts/build-card-index.mjs.
    image: `/cards/images/${uuid}.jpg`,
    foil: f === 'foil' || f === 'special',
  };
}

// ---- inventory -------------------------------------------------------------

/** Adds copies of a card edition to the inventory. */
export function addToInventory(ref: CardRef | undefined, count = 1) {
  if (!ref) return;
  const items = inventory.get();
  const existing = items.find((i) => i.key === ref.key);
  inventory.set(
    existing
      ? items.map((i) => (i.key === ref.key ? { ...i, quantity: i.quantity + count } : i))
      : [{ ...ref, quantity: count, addedAt: Date.now() }, ...items],
  );
}

/** Sets the quantity of an inventory row; 0 or less removes it. */
export function setQuantity(key: string, quantity: number) {
  const items = inventory.get();
  inventory.set(
    quantity <= 0 ? items.filter((i) => i.key !== key) : items.map((i) => (i.key === key ? { ...i, quantity } : i)),
  );
}

export function clearInventory() {
  inventory.set([]);
}

// ---- wishlist --------------------------------------------------------------

export function addToWishlist(ref: CardRef | undefined, quantity = 1) {
  if (!ref || wishlist.get().some((i) => i.key === ref.key)) return;
  wishlist.set([{ ...ref, quantity, addedAt: Date.now() }, ...wishlist.get()]);
}

/** Sets how many copies of a card edition are wanted; 0 or less takes it off the wishlist. */
export function setWishQuantity(ref: CardRef | undefined, quantity: number) {
  if (!ref) return;
  const items = wishlist.get();
  if (quantity <= 0) removeFromWishlist(ref.key);
  else if (items.some((i) => i.key === ref.key)) wishlist.set(items.map((i) => (i.key === ref.key ? { ...i, quantity } : i)));
  else addToWishlist(ref, quantity);
}

/** Puts removed wishlist rows back as they were (same date added), for undo. */
export function restoreWishlistItems(items: WishlistItem[]) {
  const keys = new Set(wishlist.get().map((i) => i.key));
  const back = items.filter((i) => !keys.has(i.key));
  if (back.length) wishlist.set([...back, ...wishlist.get()].sort((x, y) => y.addedAt - x.addedAt));
}

export function removeFromWishlist(key: string) {
  wishlist.set(wishlist.get().filter((i) => i.key !== key));
}

export function toggleWishlist(ref: CardRef | undefined) {
  if (!ref) return;
  if (wishlist.get().some((i) => i.key === ref.key)) removeFromWishlist(ref.key);
  else addToWishlist(ref);
}

/** Got one copy: add it to the inventory and want one fewer (the row goes at 0). */
export function moveWishlistToInventory(key: string) {
  const item = wishlist.get().find((i) => i.key === key);
  if (!item) return;
  const { addedAt: _, quantity: __, ...ref } = item;
  addToInventory(ref);
  setWishQuantity(ref, wantedOf(item) - 1);
}

export function clearWishlist() {
  wishlist.set([]);
}

// ---- sync support (used by auth.ts) ----------------------------------------

export function getCollection() {
  return { inventory: inventory.get(), wishlist: wishlist.get() };
}

/** Replaces both lists with the synced cloud copy. */
export function replaceCollection(next: { inventory: InventoryItem[]; wishlist: WishlistItem[] }) {
  inventory.set(next.inventory);
  wishlist.set(next.wishlist);
}

/** Called after any change to the inventory or wishlist. */
export function subscribeCollection(listener: () => void) {
  const a = inventory.subscribe(listener);
  const b = wishlist.subscribe(listener);
  return () => {
    a();
    b();
  };
}
