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
export type WishlistItem = Omit<InventoryItem, 'quantity'>;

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

/** Union of both wishlists; a card that is already owned does not stay on the wishlist. */
export function mergeWishlist(a: WishlistItem[], b: WishlistItem[], inventory: InventoryItem[]): WishlistItem[] {
  const owned = new Set(inventory.map((i) => i.key));
  const byKey = new Map<string, WishlistItem>();
  for (const item of [...a, ...b]) {
    const prev = byKey.get(item.key);
    if (!prev || item.addedAt < prev.addedAt) byKey.set(item.key, item);
  }
  return [...byKey.values()].filter((w) => !owned.has(w.key)).sort((x, y) => y.addedAt - x.addedAt);
}
