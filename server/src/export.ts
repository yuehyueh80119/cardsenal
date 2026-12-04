// POST /export/email: the collection as an Excel file, emailed to the signed-in member.
//
// The app sends the rows ready to print: which finish a row is (普卡 / 閃卡 / 特殊閃 / 簽卡) and
// its TCGplayer price come from data bundled in the app, so the sheet shows exactly what the
// app shows, including changes not synced yet.

import { t, type Lang, type Text } from './i18n.ts';
import { HttpError, MAX_ITEMS } from './validate.ts';
import { buildXlsx, colName, type Cell, type Sheet } from './xlsx.ts';

export type ExportRow = { name: string; edition: string; rarity: string; finish: string; quantity: number; price: number | null };
export type ExportWishRow = Omit<ExportRow, 'quantity'> & { want: number; owned: number };
export type ExportInput = { inventory: ExportRow[]; wishlist: ExportWishRow[]; pricesUpdatedAt?: string };

const bad = (message: Text) => new HttpError(400, message);

function text(row: Record<string, unknown>, field: string, max: number, required = true): string {
  const v = row[field];
  if (typeof v !== 'string' || v.length > max || (required && !v)) throw bad(t(`匯出資料格式不正確（${field}）`, `Invalid export data (${field})`));
  return v;
}

function count(row: Record<string, unknown>, field: string): number {
  const v = row[field];
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 99_999) throw bad(t(`匯出資料格式不正確（${field}）`, `Invalid export data (${field})`));
  return v as number;
}

function price(row: Record<string, unknown>): number | null {
  const v = row.price;
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10_000_000) throw bad(t('匯出資料格式不正確（price）', 'Invalid export data (price)'));
  return v;
}

function rows(value: unknown, label: Text): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw bad(t(`${label.zh}格式不正確`, `Invalid ${label.en}`));
  if (value.length > MAX_ITEMS) throw bad(t(`${label.zh}最多 ${MAX_ITEMS.toLocaleString()} 筆`, `The ${label.en} can have at most ${MAX_ITEMS.toLocaleString()} rows`));
  return value.map((r) => {
    if (!r || typeof r !== 'object') throw bad(t(`${label.zh}格式不正確`, `Invalid ${label.en}`));
    return r as Record<string, unknown>;
  });
}

const base = (r: Record<string, unknown>) => ({
  name: text(r, 'name', 200),
  edition: text(r, 'edition', 100),
  rarity: text(r, 'rarity', 20, false),
  finish: text(r, 'finish', 60),
  price: price(r),
});

export function parseExport(body: unknown): ExportInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const inventory = rows(b.inventory, t('庫存', 'collection')).map((r) => ({ ...base(r), quantity: count(r, 'quantity') }));
  const wishlist = rows(b.wishlist, t('願望清單', 'wishlist')).map((r) => ({ ...base(r), want: count(r, 'want'), owned: count(r, 'owned') }));
  if (!inventory.length && !wishlist.length) throw bad(t('庫存和願望清單都是空的，沒有東西可以匯出', 'Your collection and wishlist are both empty: nothing to export'));
  const at = typeof b.pricesUpdatedAt === 'string' && !Number.isNaN(Date.parse(b.pricesUpdatedAt)) ? b.pricesUpdatedAt : undefined;
  return { inventory, wishlist, pricesUpdatedAt: at };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** e.g. 2026-12-04, in Taiwan time */
export const taipeiDate = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

/** `qty × price` per row, then a total row: SUM of the quantity and subtotal columns. */
function withTotals(
  rows: Cell[][],
  qtyCol: number,
  priceCol: number,
  subCol: number,
  items: { qty: number; price: number | null }[],
  totalLabel: string,
) {
  const q = colName(qtyCol);
  const p = colName(priceCol);
  const out = rows.map((row, i) => {
    const { qty, price } = items[i];
    const r = i + 2;
    row[subCol] = price == null ? null : { formula: `${q}${r}*${p}${r}`, value: round2(qty * price) };
    return row;
  });
  const last = rows.length + 1;
  const total: Cell[] = [];
  total[0] = totalLabel;
  total[qtyCol] = { formula: `SUM(${q}2:${q}${last})`, value: items.reduce((n, i) => n + i.qty, 0) };
  const s = colName(subCol);
  total[subCol] = {
    formula: `SUM(${s}2:${s}${last})`,
    value: round2(items.reduce((n, i) => n + (i.price ?? 0) * i.qty, 0)),
  };
  return [...out, total];
}

export function buildExport(input: ExportInput, lang: Lang = 'zh') {
  const L = (text: Text) => text[lang];
  const inv = input.inventory;
  const inventory: Sheet = {
    name: L(t('庫存', 'Collection')),
    columns: [
      { header: L(t('卡名', 'Card')), width: 32 },
      { header: L(t('版本', 'Edition')), width: 14 },
      { header: L(t('稀有度', 'Rarity')), width: 8 },
      { header: L(t('卡種', 'Finish')), width: 18 },
      { header: L(t('數量', 'Qty')), width: 8 },
      { header: L(t('單價', 'Price')), width: 11, usd: true },
      { header: L(t('小計', 'Subtotal')), width: 12, usd: true },
    ],
    rows: withTotals(
      inv.map((r) => [r.name, r.edition, r.rarity, r.finish, r.quantity, r.price, null]),
      4,
      5,
      6,
      inv.map((r) => ({ qty: r.quantity, price: r.price })),
      L(t('合計', 'Total')),
    ),
    boldRows: [inv.length],
  };

  const wish = input.wishlist;
  const wishlist: Sheet = {
    name: L(t('願望清單', 'Wishlist')),
    columns: [
      { header: L(t('卡名', 'Card')), width: 32 },
      { header: L(t('版本', 'Edition')), width: 14 },
      { header: L(t('稀有度', 'Rarity')), width: 8 },
      { header: L(t('卡種', 'Finish')), width: 18 },
      { header: L(t('想要', 'Want')), width: 8 },
      { header: L(t('已有', 'Owned')), width: 8 },
      { header: L(t('單價', 'Price')), width: 11, usd: true },
      { header: L(t('買齊花費', 'To complete')), width: 12, usd: true },
    ],
    rows: withTotals(
      wish.map((r) => [r.name, r.edition, r.rarity, r.finish, r.want, r.owned, r.price, null]),
      4,
      6,
      7,
      wish.map((r) => ({ qty: r.want, price: r.price })),
      L(t('合計', 'Total')),
    ),
    boldRows: [wish.length],
  };

  if (input.pricesUpdatedAt) {
    const day = taipeiDate(Date.parse(input.pricesUpdatedAt));
    const note = L(t(`價格：TCGplayer 市價（美元），資料日期 ${day}`, `Prices: TCGplayer market price (USD), as of ${day}`));
    inventory.rows.push([], [note]);
    wishlist.rows.push([], [note]);
  }

  const copies = inv.reduce((n, r) => n + r.quantity, 0);
  const value = round2(inv.reduce((n, r) => n + (r.price ?? 0) * r.quantity, 0));
  return { xlsx: buildXlsx([inventory, wishlist]), copies, value };
}
