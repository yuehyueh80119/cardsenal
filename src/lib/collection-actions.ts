// Inventory and wishlist changes started by a button, each confirmed with a short toast that
// can undo it (src/components/toast.tsx). Direct edits such as the − / + steppers don't toast:
// the number on screen already shows what happened.

import { finishLabel, finishOf } from './finish';
import { formatNumber, plural, tr } from './i18n';
import { showToast } from './toast';
import {
  addToInventory,
  addToWishlist,
  getCollection,
  removeFromWishlist,
  restoreWishlistItems,
  setQuantity,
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
    title: titled(tr('已加入庫存', 'Added to collection'), ref),
    detail: tr(`${describe(ref)} · 共 ${before + 1} 張`, `${describe(ref)} · ${formatNumber(before + 1)} total`),
    foil: foilAccent(ref),
    undo: () => setQuantity(ref.key, before),
  });
}

export function addCardToWishlist(ref: CardRef | undefined) {
  if (!ref) return;
  addToWishlist(ref);
  showToast({ title: titled(tr('已加入願望清單', 'Added to wishlist'), ref), detail: describe(ref), foil: foilAccent(ref), undo: () => removeFromWishlist(ref.key) });
}

/** Removes wishlist rows (the database list removes every edition of a card at once). */
export function removeCardsFromWishlist(keys: string[]) {
  const removed = getCollection().wishlist.filter((i) => keys.includes(i.key));
  if (!removed.length) return;
  removed.forEach((i) => removeFromWishlist(i.key));
  showToast({
    title: tr('已移出願望清單', 'Removed from wishlist'),
    detail: removed.length === 1 ? describe(removed[0]) : tr(
            `${removed[0].name} · ${removed.length} 個版本`,
            `${removed[0].name} · ${removed.length} ${plural(removed.length, 'edition', 'editions')}`,
          ),
    undo: () => restoreWishlistItems(removed),
  });
}

export function toggleCardWishlist(ref: CardRef | undefined) {
  if (!ref) return;
  if (getCollection().wishlist.some((i) => i.key === ref.key)) removeCardsFromWishlist([ref.key]);
  else addCardToWishlist(ref);
}
