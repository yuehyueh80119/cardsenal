// POST /export/email: the collection as an Excel file, emailed to the signed-in member.
//
// The app sends the rows ready to print: which finish a row is (普卡 / 閃卡 / 特殊閃 / 簽卡) and
// its TCGplayer price come from data bundled in the app, so the sheet shows exactly what the
// app shows, including changes not synced yet.

import { HttpError, MAX_ITEMS } from './validate.ts';
import { buildXlsx, colName, type Cell, type Sheet } from './xlsx.ts';

export type ExportRow = { name: string; edition: string; rarity: string; finish: string; quantity: number; price: number | null };
export type ExportWishRow = Omit<ExportRow, 'quantity'> & { want: number; owned: number };
export type ExportInput = { inventory: ExportRow[]; wishlist: ExportWishRow[]; pricesUpdatedAt?: string };

const bad = (message: string) => new HttpError(400, message);

function text(row: Record<string, unknown>, field: string, max: number, required = true): string {
  const v = row[field];
  if (typeof v !== 'string' || v.length > max || (required && !v)) throw bad(`匯出資料格式不正確（${field}）`);
  return v;
}

function count(row: Record<string, unknown>, field: string): number {
  const v = row[field];
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 99_999) throw bad(`匯出資料格式不正確（${field}）`);
  return v as number;
}

function price(row: Record<string, unknown>): number | null {
  const v = row.price;
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10_000_000) throw bad('匯出資料格式不正確（price）');
  return v;
}

function rows(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw bad(`${label}格式不正確`);
  if (value.length > MAX_ITEMS) throw bad(`${label}最多 ${MAX_ITEMS.toLocaleString()} 筆`);
  return value.map((r) => {
    if (!r || typeof r !== 'object') throw bad(`${label}格式不正確`);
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
  const inventory = rows(b.inventory, '庫存').map((r) => ({ ...base(r), quantity: count(r, 'quantity') }));
  const wishlist = rows(b.wishlist, '願望清單').map((r) => ({ ...base(r), want: count(r, 'want'), owned: count(r, 'owned') }));
  if (!inventory.length && !wishlist.length) throw bad('庫存和願望清單都是空的，沒有東西可以匯出');
  const at = typeof b.pricesUpdatedAt === 'string' && !Number.isNaN(Date.parse(b.pricesUpdatedAt)) ? b.pricesUpdatedAt : undefined;
  return { inventory, wishlist, pricesUpdatedAt: at };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** e.g. 2026-12-04, in Taiwan time */
export const taipeiDate = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

/** `qty × price` per row, then a total row: SUM of the quantity and subtotal columns. */
function withTotals(rows: Cell[][], qtyCol: number, priceCol: number, subCol: number, items: { qty: number; price: number | null }[]) {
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
  total[0] = '合計';
  total[qtyCol] = { formula: `SUM(${q}2:${q}${last})`, value: items.reduce((n, i) => n + i.qty, 0) };
  const s = colName(subCol);
  total[subCol] = {
    formula: `SUM(${s}2:${s}${last})`,
    value: round2(items.reduce((n, i) => n + (i.price ?? 0) * i.qty, 0)),
  };
  return [...out, total];
}

export function buildExport(input: ExportInput) {
  const inv = input.inventory;
  const inventory: Sheet = {
    name: '庫存',
    columns: [
      { header: '卡名', width: 32 },
      { header: '版本', width: 14 },
      { header: '稀有度', width: 8 },
      { header: '卡種', width: 18 },
      { header: '數量', width: 8 },
      { header: '單價', width: 11, usd: true },
      { header: '小計', width: 12, usd: true },
    ],
    rows: withTotals(
      inv.map((r) => [r.name, r.edition, r.rarity, r.finish, r.quantity, r.price, null]),
      4,
      5,
      6,
      inv.map((r) => ({ qty: r.quantity, price: r.price })),
    ),
    boldRows: [inv.length],
  };

  const wish = input.wishlist;
  const wishlist: Sheet = {
    name: '願望清單',
    columns: [
      { header: '卡名', width: 32 },
      { header: '版本', width: 14 },
      { header: '稀有度', width: 8 },
      { header: '卡種', width: 18 },
      { header: '想要', width: 8 },
      { header: '已有', width: 8 },
      { header: '單價', width: 11, usd: true },
      { header: '買齊花費', width: 12, usd: true },
    ],
    rows: withTotals(
      wish.map((r) => [r.name, r.edition, r.rarity, r.finish, r.want, r.owned, r.price, null]),
      4,
      6,
      7,
      wish.map((r) => ({ qty: r.want, price: r.price })),
    ),
    boldRows: [wish.length],
  };

  if (input.pricesUpdatedAt) {
    const note = `價格：TCGplayer 市價（美元），資料日期 ${taipeiDate(Date.parse(input.pricesUpdatedAt))}`;
    inventory.rows.push([], [note]);
    wishlist.rows.push([], [note]);
  }

  const copies = inv.reduce((n, r) => n + r.quantity, 0);
  const value = round2(inv.reduce((n, r) => n + (r.price ?? 0) * r.quantity, 0));
  return { xlsx: buildXlsx([inventory, wishlist]), copies, value };
}
