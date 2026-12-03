// Turns edits to the on-device collection into per-card API calls (see auth.ts).
// Pure functions, so they can be unit tested (scripts/changes.test.mjs).

import type { InventoryItem, WishlistItem } from '../inventory';
import type { CollectionChange } from './types';

type Collection = { inventory: InventoryItem[]; wishlist: WishlistItem[] };
type List = 'inventory' | 'wishlist';

function diffList<T extends WishlistItem>(list: List, prev: T[], next: T[]): CollectionChange[] {
  if (next.length === 0 && prev.length > 1) return [{ list, op: 'clear' }];
  const before = new Map(prev.map((i) => [i.key, i]));
  const after = new Map(next.map((i) => [i.key, i]));
  const changes: CollectionChange[] = [];
  for (const key of before.keys()) if (!after.has(key)) changes.push({ list, op: 'delete', key });
  for (const [key, item] of after) {
    const old = before.get(key);
    if (!old || JSON.stringify(old) !== JSON.stringify(item))
      changes.push({ list, op: 'put', item } as unknown as CollectionChange);
  }
  return changes;
}

/** The API calls that turn `prev` into `next`. Clearing a whole list is one call. */
export function diffCollection(prev: Collection, next: Collection): CollectionChange[] {
  return [...diffList('inventory', prev.inventory, next.inventory), ...diffList('wishlist', prev.wishlist, next.wishlist)];
}

const keyOf = (c: CollectionChange) => (c.op === 'put' ? c.item.key : c.op === 'delete' ? c.key : null);

/**
 * Adds changes to the waiting queue. A put or delete replaces any waiting change to the same
 * card (each put carries the card's whole state), and a clear replaces everything waiting for
 * that list, so the queue never grows past one entry per card.
 */
export function enqueue(queue: CollectionChange[], changes: CollectionChange[]): CollectionChange[] {
  let next = queue;
  for (const change of changes) {
    const key = keyOf(change);
    next = next.filter((c) => c.list !== change.list || (change.op !== 'clear' && keyOf(c) !== key));
    next = [...next, change];
  }
  return next;
}
