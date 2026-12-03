// Which kind of copy a row is: 一般 (normal), ✦ 閃卡 (foil), or ◆ 簽卡 — the collector rarities
// CSR, CUR and CPR. Collector editions are their own category with a single finish, so they are
// never counted as 一般 or 閃卡, whatever the row's foil flag says.

import { cardIndex } from './card-index';

export type Finish = 'normal' | 'foil' | 'collector';

/** Rarity numbers 7–9 in the API (see RARITY in api.ts). */
export const COLLECTOR_CODES = ['CSR', 'CUR', 'CPR'];

export const isCollectorRarity = (rarity: number | string) =>
  typeof rarity === 'number' ? rarity >= 7 && rarity <= 9 : COLLECTOR_CODES.includes(rarity);

const collectorEditions = new Set(cardIndex.flatMap((c) => c.e.filter((e) => isCollectorRarity(e[3])).map((e) => e[2])));

export const isCollectorEdition = (editionUuid: string | undefined) => !!editionUuid && collectorEditions.has(editionUuid);

export function finishOf(item: { rarity: string; editionUuid?: string; foil?: boolean }): Finish {
  if (isCollectorRarity(item.rarity) || isCollectorEdition(item.editionUuid)) return 'collector';
  return item.foil ? 'foil' : 'normal';
}

/** With the marker glyph, for buttons, rows and toasts. */
export const FINISH_LABEL: Record<Finish, string> = { normal: '一般', foil: '✦ 閃卡', collector: '◆ 簽卡' };
/** Without the glyph, for accessibility labels and tabs. */
export const FINISH_NAME: Record<Finish, string> = { normal: '一般', foil: '閃卡', collector: '簽卡' };

/** Edition pickers list the default edition first, then 簽卡 editions so they are in view, then the rest. */
export const editionRank = (isDefault: boolean, rarity: number) => (isDefault ? 0 : isCollectorRarity(rarity) ? 1 : 2);
