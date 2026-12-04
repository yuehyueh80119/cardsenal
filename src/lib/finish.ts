// Which kind of copy a row is — the categories the inventory, wishlist and database are split by:
//   普卡 (normal), ✦ 閃卡 (foil), ✧ 特殊閃 (special foil prints: Aurora / Interference / Fractured
//   Curio, Quicksilver) and ◆ 簽卡 (the collector rarities CSR, CUR and CPR).
// Collector editions have a single finish, so they are never 普卡 or 閃卡 whatever the foil flag
// says. A special foil is stored as a foil whose key ends in `:special` (see cardKey); its name
// comes from the card index, so nothing else has to be stored or synced.

import { cardIndex } from './card-index';
import { tr } from './i18n';
import type { IndexEntry } from './match';

export type Finish = 'normal' | 'foil' | 'special' | 'collector';
export const FINISHES: Finish[] = ['normal', 'foil', 'special', 'collector'];

type IndexEdition = IndexEntry['e'][number];

/** Rarity numbers 7–9 in the API (see RARITY in api.ts). */
export const COLLECTOR_CODES = ['CSR', 'CUR', 'CPR'];

export const isCollectorRarity = (rarity: number | string) =>
  typeof rarity === 'number' ? rarity >= 7 && rarity <= 9 : COLLECTOR_CODES.includes(rarity);

const editions = new Map(cardIndex.flatMap((c) => c.e.map((e) => [e[2], e] as const)));

export const isCollectorEdition = (editionUuid: string | undefined) =>
  !!editionUuid && isCollectorRarity(editions.get(editionUuid)?.[3] ?? 0);

/** The edition's special foil print, e.g. "Aurora Curio"; undefined when it has none. */
export const specialNameOf = (editionUuid: string | undefined) => (editionUuid ? editions.get(editionUuid)?.[6] || undefined : undefined);

/**
 * Finishes an edition was printed in, from the official print-run data: 簽卡 editions only as
 * 簽卡; others as 普卡 unless foil-only, 閃卡 unless nonfoil-only, plus 特殊閃 when they have one.
 */
export function editionFinishes(e: IndexEdition): Finish[] {
  const [, , , rarity, foilOnly, noFoil, special] = e;
  if (isCollectorRarity(rarity)) return ['collector'];
  const out: Finish[] = [];
  if (!foilOnly) out.push('normal');
  if (!noFoil) out.push('foil');
  if (special) out.push('special');
  return out.length ? out : ['normal'];
}

export const editionFinishesOf = (editionUuid: string) => {
  const e = editions.get(editionUuid);
  return e ? editionFinishes(e) : (['normal', 'foil'] as Finish[]);
};

export function finishOf(item: { key?: string; rarity: string; editionUuid?: string; foil?: boolean }): Finish {
  if (isCollectorRarity(item.rarity) || isCollectorEdition(item.editionUuid)) return 'collector';
  if (item.key?.endsWith(':special')) return 'special';
  return item.foil ? 'foil' : 'normal';
}

/** With the marker glyph, for buttons, rows and toasts. */
export const FINISH_LABEL: Record<Finish, string> = {
  normal: tr('普卡', 'Normal'),
  foil: tr('✦ 閃卡', '✦ Foil'),
  special: tr('✧ 特殊閃', '✧ Special'),
  collector: tr('◆ 簽卡', '◆ Collector'),
};
/** Without the glyph, for accessibility labels and tabs. */
export const FINISH_NAME: Record<Finish, string> = {
  normal: tr('普卡', 'Normal'),
  foil: tr('閃卡', 'Foil'),
  special: tr('特殊閃', 'Special'),
  collector: tr('簽卡', 'Collector'),
};

/** Like FINISH_LABEL, but a special foil says which one: "✧ Aurora Curio". */
export const finishLabel = (finish: Finish, editionUuid?: string) =>
  finish === 'special' ? `✧ ${specialNameOf(editionUuid) ?? tr('特殊閃', 'Special')}` : FINISH_LABEL[finish];
export const finishName = (finish: Finish, editionUuid?: string) =>
  finish === 'special' ? (specialNameOf(editionUuid) ?? tr('特殊閃', 'Special foil')) : FINISH_NAME[finish];

/** Edition pickers list the default edition first, then 簽卡 editions so they are in view, then the rest. */
export const editionRank = (isDefault: boolean, rarity: number) => (isDefault ? 0 : isCollectorRarity(rarity) ? 1 : 2);
