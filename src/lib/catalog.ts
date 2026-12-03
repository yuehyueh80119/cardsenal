// Browsing and filtering the built-in card index (the "資料庫" tab).
// Pure TypeScript with no React Native imports, so it can be unit-tested in Node.

import { normalize, type IndexEntry } from './match';

export type CatalogFilter = {
  query?: string;
  /** element code, e.g. 'FIRE' */
  element?: string;
  /** type code, e.g. 'ALLY' */
  type?: string;
};

/** Elements in the order shown as filter chips. */
export const ELEMENTS = ['NORM', 'FIRE', 'WATER', 'WIND', 'ARCANE', 'TERA', 'CRUX', 'ASTRA', 'LUXEM', 'UMBRA', 'NEOS', 'EXIA', 'EXALTED'];

/** Main card types shown as filter chips. */
export const TYPES = ['CHAMPION', 'ALLY', 'ACTION', 'ATTACK', 'ITEM', 'WEAPON', 'REGALIA', 'PHANTASIA', 'DOMAIN', 'MASTERY'];

export const ELEMENT_COLORS: Record<string, string> = {
  NORM: '#b8b8b8',
  FIRE: '#ff6b4a',
  WATER: '#4aa8ff',
  WIND: '#5fd38d',
  ARCANE: '#7d8cff',
  TERA: '#c9a15b',
  CRUX: '#d4d4f7',
  ASTRA: '#9fd4ff',
  LUXEM: '#ffe07a',
  UMBRA: '#a77bff',
  NEOS: '#6ff0e0',
  EXIA: '#ff8fd0',
  EXALTED: '#ffd700',
};

/** "FIRE" → "Fire", "GREATER BOON" → "Greater Boon" */
export const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** "4R" → "4 Reserve", "3M" → "3 Memory" */
export function costLabel(co: string): string {
  if (!co) return '';
  const unit = co.slice(-1) === 'M' ? 'Memory' : 'Reserve';
  return `${co.slice(0, -1)} ${unit}`;
}

/** Filters the index; name matches that start with the query come first. */
export function filterCatalog(index: IndexEntry[], f: CatalogFilter): IndexEntry[] {
  const q = normalize(f.query ?? '');
  const starts: IndexEntry[] = [];
  const contains: IndexEntry[] = [];
  for (const c of index) {
    if (f.element && c.el !== f.element) continue;
    if (f.type && !c.t.includes(f.type)) continue;
    if (!q) {
      starts.push(c);
      continue;
    }
    const n = normalize(c.n);
    if (n.startsWith(q)) starts.push(c);
    else if (n.includes(q)) contains.push(c);
  }
  return [...starts, ...contains];
}

/** Inventory / wishlist search: the card name or the printed edition ("DOA Alter 242"). */
export function matchesCard(item: { name: string; editionLabel: string }, query: string): boolean {
  const q = normalize(query);
  return !q || normalize(item.name).includes(q) || normalize(item.editionLabel).includes(q);
}
