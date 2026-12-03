// Inventory and wishlist changes started by a button, each confirmed with a short toast that
// can undo it (src/components/toast.tsx). Direct edits such as the − / + steppers don't toast:
// the number on screen already shows what happened.

import { finishLabel, finishOf } from './finish';
import { showToast } from './toast';
import {
  addToInventory,
  addToWishlist,
  getCollection,
  removeFromWishlist,
  restoreWishlistItems,
  setQuantity,
  setWishQuantity,
  wantedOf,
  type CardRef,
} from './inventory';

const quantityOf = (key: string) => getCollection().inventory.find((i) => i.key === key)?.quantity ?? 0;
const describe = (ref: CardRef) => `${ref.name} · ${ref.editionLabel}`;
// The finish goes in the title so the detail line keeps room for the count.
const titled = (title: string, ref: CardRef) => {
  const finish = finishOf(ref);
  return finish === 'normal' ? title : `${title} · ${finishLabel(finish, ref.editionUuid)}`;
};
/** Lilac accent for foils and special foils; 簽卡 keep the gold. */
const foilAccent = (ref: CardRef) => finishOf(ref) === 'foil' || finishOf(ref) === 'special';

/** "＋ 庫存": one more copy. */
export function addCardToInventory(ref: CardRef | undefined) {
  if (!ref) return;
  const before = quantityOf(ref.key);
  addToInventory(ref);
  showToast({
    title: titled('已加入庫存', ref),
    detail: `${describe(ref)} · 共 ${before + 1} 張`,
    foil: foilAccent(ref),
    undo: () => setQuantity(ref.key, before),
  });
}

export function addCardToWishlist(ref: CardRef | undefined) {
  if (!ref) return;
  addToWishlist(ref);
  showToast({ title: titled('已加入願望清單', ref), detail: describe(ref), foil: foilAccent(ref), undo: () => removeFromWishlist(ref.key) });
}

/** Removes wishlist rows (the database list removes every edition of a card at once). */
export function removeCardsFromWishlist(keys: string[]) {
  const removed = getCollection().wishlist.filter((i) => keys.includes(i.key));
  if (!removed.length) return;
  removed.forEach((i) => removeFromWishlist(i.key));
  showToast({
    title: '已移出願望清單',
    detail: removed.length === 1 ? describe(removed[0]) : `${removed[0].name} · ${removed.length} 個版本`,
    undo: () => restoreWishlistItems(removed),
  });
}

export function toggleCardWishlist(ref: CardRef | undefined) {
  if (!ref) return;
  if (getCollection().wishlist.some((i) => i.key === ref.key)) removeCardsFromWishlist([ref.key]);
  else addCardToWishlist(ref);
}

/** "已取得": one copy into the inventory, one fewer wanted (off the wishlist at 0). */
export function moveWishlistCardToInventory(key: string) {
  const item = getCollection().wishlist.find((i) => i.key === key);
  if (!item) return;
  const before = quantityOf(key);
  const { addedAt: _, quantity: __, ...ref } = item;
  addToInventory(ref);
  setWishQuantity(ref, wantedOf(item) - 1);
  const left = wantedOf(item) - 1;
  showToast({
    title: titled('已加入庫存', ref),
    detail: `${describe(ref)} · 庫存 ${before + 1} 張${left > 0 ? ` · 還想要 ${left} 張` : ''}`,
    foil: foilAccent(ref),
    undo: () => {
      setQuantity(key, before);
      if (left > 0) setWishQuantity(ref, wantedOf(item));
      else restoreWishlistItems([item]);
    },
  });
}
