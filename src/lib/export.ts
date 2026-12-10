// The collection as rows for the Excel export (POST /export/email): finish names and prices
// come from the app's bundled data, so the file matches what the app shows.

import type { ExportData } from './backend/types';
import { finishName, finishOf, FINISHES } from './finish';
import { wantedOf, type InventoryItem, type WishlistItem } from './inventory';
import { itemPrice, pricesUpdatedAt } from './prices';

/** 普卡, 閃卡, 特殊閃, 簽卡 (as the tabs), then by card name and edition. */
function sorted<T extends InventoryItem | WishlistItem>(items: T[]): T[] {
  const rank = (i: T) => FINISHES.indexOf(finishOf(i));
  return [...items].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name) || a.editionLabel.localeCompare(b.editionLabel, undefined, { numeric: true }),
  );
}

const base = (i: InventoryItem | WishlistItem) => ({
  name: i.name,
  edition: i.editionLabel,
  rarity: i.rarity,
  // A special foil says which one, e.g. "Aurora Curio".
  finish: finishName(finishOf(i), i.editionUuid),
  price: itemPrice(i),
});

export function exportData(inventory: InventoryItem[], wishlist: WishlistItem[]): ExportData {
  const owned = new Map(inventory.map((i) => [i.key, i.quantity]));
  return {
    inventory: sorted(inventory).map((i) => ({ ...base(i), quantity: i.quantity })),
    wishlist: sorted(wishlist).map((i) => ({ ...base(i), want: wantedOf(i), owned: owned.get(i.key) ?? 0 })),
    pricesUpdatedAt: pricesUpdatedAt(),
  };
}
