// Input checks for request bodies. Anything that fails throws HttpError(400) with a message
// the app can show to the user.

import type { InventoryItem, WishlistItem } from './merge.ts';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const bad = (message: string) => new HttpError(400, message);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_ITEMS = 20_000;

export function parseEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 254) throw bad('Email 格式不正確');
  return email;
}

export function parseCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim() : '';
  if (!/^\d{6}$/.test(code)) throw bad('驗證碼是 6 位數字');
  return code;
}

export function parseDisplayName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) throw bad('暱稱不能是空的');
  if ([...name].length > 30) throw bad('暱稱最多 30 個字');
  return name;
}

function str(item: Record<string, unknown>, field: string, max: number): string {
  const v = item[field];
  if (typeof v !== 'string' || !v || v.length > max) throw bad(`卡片資料格式不正確（${field}）`);
  return v;
}

function card(raw: unknown) {
  if (!raw || typeof raw !== 'object') throw bad('卡片資料格式不正確');
  const item = raw as Record<string, unknown>;
  const slug = str(item, 'slug', 200);
  const editionUuid = str(item, 'editionUuid', 100);
  const foil = item.foil === true;
  const key = str(item, 'key', 320);
  // Foils end in :foil, or :special for a special foil print (Curio, Quicksilver).
  const base = `${slug}:${editionUuid}`;
  if (foil ? key !== `${base}:foil` && key !== `${base}:special` : key !== base) throw bad('卡片資料格式不正確（key）');
  const addedAt = item.addedAt;
  if (typeof addedAt !== 'number' || !Number.isFinite(addedAt) || addedAt <= 0) throw bad('卡片資料格式不正確（addedAt）');
  return {
    key,
    slug,
    name: str(item, 'name', 200),
    editionUuid,
    editionLabel: str(item, 'editionLabel', 100),
    rarity: str(item, 'rarity', 20),
    image: str(item, 'image', 300),
    foil,
    addedAt: Math.round(addedAt),
  };
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw bad(`${label}格式不正確`);
  if (value.length > MAX_ITEMS) throw bad(`${label}最多 ${MAX_ITEMS.toLocaleString()} 筆`);
  return value;
}

function quantityOf(raw: unknown): number {
  const quantity = (raw as Record<string, unknown>)?.quantity;
  if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 99_999)
    throw bad('卡片數量必須是 1 以上的整數');
  return quantity as number;
}

/** Body of PUT /inventory/:key. The key in the path must match the card fields. */
export function parseInventoryItem(raw: unknown, pathKey: string): InventoryItem {
  const item = card({ key: pathKey, ...(raw as object) });
  if (item.key !== pathKey) throw bad('卡片資料和網址不一致（key）');
  return { ...item, quantity: quantityOf(raw) };
}

/** Copies wanted on a wishlist row; apps from before the field existed send none, which means 1. */
function wantedOf(raw: unknown): number {
  return (raw as Record<string, unknown>)?.quantity === undefined ? 1 : quantityOf(raw);
}

/** Body of PUT /wishlist/:key. */
export function parseWishlistItem(raw: unknown, pathKey: string): WishlistItem {
  const item = card({ key: pathKey, ...(raw as object) });
  if (item.key !== pathKey) throw bad('卡片資料和網址不一致（key）');
  return { ...item, quantity: wantedOf(raw) };
}

export function parseSync(body: unknown): { mode: 'merge' | 'push'; inventory: InventoryItem[]; wishlist: WishlistItem[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.mode !== 'merge' && b.mode !== 'push') throw bad('同步模式不正確');
  const inventory = list(b.inventory, '庫存').map((raw) => ({ ...card(raw), quantity: quantityOf(raw) }));
  const wishlist = list(b.wishlist, '願望清單').map((raw) => ({ ...card(raw), quantity: wantedOf(raw) }));
  return { mode: b.mode, inventory, wishlist };
}
