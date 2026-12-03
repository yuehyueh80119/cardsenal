// How a device's collection and the cloud copy are combined on a "merge" sync.
// The real server must apply the same rules (see docs/member-api.md).
// No runtime imports, so it can be unit-tested in Node.

import type { InventoryItem, WishlistItem } from '../inventory';

/** Same card edition on both sides → keep the larger quantity (never add them up twice). */
export function mergeInventory(a: InventoryItem[], b: InventoryItem[]): InventoryItem[] {
  const byKey = new Map<string, InventoryItem>();
  for (const item of [...a, ...b]) {
    const prev = byKey.get(item.key);
    if (!prev) byKey.set(item.key, item);
    else
      byKey.set(item.key, {
        ...prev,
        quantity: Math.max(prev.quantity, item.quantity),
        addedAt: Math.min(prev.addedAt, item.addedAt),
      });
  }
  return [...byKey.values()].sort((x, y) => y.addedAt - x.addedAt);
}

/** Union of both wishlists; the same card edition on both sides keeps the larger wanted quantity.
 *  Owned cards stay: the wishlist says how many copies are wanted, next to how many are owned. */
export function mergeWishlist(a: WishlistItem[], b: WishlistItem[]): WishlistItem[] {
  const byKey = new Map<string, WishlistItem>();
  for (const item of [...a, ...b]) {
    const prev = byKey.get(item.key);
    if (!prev) byKey.set(item.key, item);
    else
      byKey.set(item.key, {
        ...prev,
        quantity: Math.max(prev.quantity ?? 1, item.quantity ?? 1),
        addedAt: Math.min(prev.addedAt, item.addedAt),
      });
  }
  return [...byKey.values()].sort((x, y) => y.addedAt - x.addedAt);
}
