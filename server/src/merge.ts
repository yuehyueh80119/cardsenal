// How a device's collection and the cloud copy are combined on a "merge" sync.
// Same rules as the app's test mode (src/lib/backend/merge.ts in the app); keep them in step.

export type InventoryItem = {
  key: string;
  slug: string;
  name: string;
  editionUuid: string;
  editionLabel: string;
  rarity: string;
  image: string;
  foil: boolean;
  quantity: number;
  addedAt: number;
};
/** quantity: copies wanted. */
export type WishlistItem = InventoryItem;

/** Same card edition and finish on both sides → keep the larger quantity (never add them up twice). */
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
 *  Owned cards stay: the app shows how many are wanted next to how many are owned. */
export function mergeWishlist(a: WishlistItem[], b: WishlistItem[]): WishlistItem[] {
  return mergeInventory(a, b);
}
