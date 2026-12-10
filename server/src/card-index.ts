// The compact card index (name, slug, editions, ...) built from the official API's card JSON.
// The app bundles it as src/data/card-index.json for on-device scan matching (written by
// scripts/build-card-index.mjs); the server builds the same index from its card cache to match
// TCGplayer prices (prices.ts). No imports, so the root scripts can load this file directly.

/** [setPrefix, collectorNumber, editionUuid, rarity, foilOnly?, noFoil?, special foil name?] */
export type IndexEdition = [string, string, string, number, (0 | 1)?, (0 | 1)?, string?];

export type IndexEntry = {
  /** card name */
  n: string;
  /** slug */
  s: string;
  /** default edition uuid */
  d: string;
  /** types, e.g. ['ALLY'] */
  t: string[];
  /** element, e.g. 'FIRE' */
  el: string;
  /** classes */
  cl: string[];
  /** cost: number + M (memory) or R (reserve); empty if none */
  co: string;
  e: IndexEdition[];
};

type ApiRun = { foil?: boolean; variants?: { description?: string }[] };
export type ApiCard = {
  name: string;
  slug: string;
  default_edition?: string;
  types?: string[];
  element?: string;
  classes?: string[];
  cost_memory?: number | null;
  cost_reserve?: number | null;
  editions?: {
    uuid: string;
    collector_number?: string;
    rarity?: number;
    set?: { prefix?: string };
    thema_foil?: unknown;
    thema_nonfoil?: unknown;
    circulations?: ApiRun[];
    circulationTemplates?: ApiRun[];
  }[];
};

/**
 * One index entry per card.
 * foilOnly is 1 for editions printed only as foils (the API has foil data but no nonfoil data, or
 *   lists only foil print runs); noFoil is 1 for editions the API lists only nonfoil print runs for.
 * special names the edition's special foil print, e.g. "Aurora Curio" or "Quicksilver" (a FOIL
 *   circulation variant described as "… Foil"; at most one per edition, same image as the edition).
 * Trailing fields that don't apply are left out; earlier ones are 0 when a later one is set.
 */
export function indexEntry(card: ApiCard): IndexEntry {
  const cost = card.cost_memory ?? card.cost_reserve;
  return {
    n: card.name,
    s: card.slug,
    d: card.default_edition ?? card.editions?.[0]?.uuid ?? '',
    t: card.types ?? [],
    el: card.element ?? '',
    cl: card.classes ?? [],
    co: cost == null ? '' : `${cost}${card.cost_memory != null ? 'M' : 'R'}`,
    e: (card.editions ?? []).map((ed) => {
      const runs = [...(ed.circulations ?? []), ...(ed.circulationTemplates ?? [])];
      const foilOnly = (ed.thema_nonfoil == null && ed.thema_foil != null) || (runs.length > 0 && runs.every((r) => r.foil)) ? 1 : 0;
      const noFoil = runs.length > 0 && !runs.some((r) => r.foil) ? 1 : 0;
      const variant = runs
        .filter((r) => r.foil)
        .flatMap((r) => r.variants ?? [])
        .find((v) => / Foil$/.test(v.description ?? ''));
      const special = variant ? variant.description!.replace(/ Foil$/, '') : '';
      const e: (string | number)[] = [ed.set?.prefix ?? '', ed.collector_number ?? '', ed.uuid, ed.rarity ?? 0, foilOnly, noFoil, special];
      while (e.length > 4 && !e[e.length - 1]) e.pop();
      return e as IndexEdition;
    }),
  };
}

/** The whole index, sorted by name. Later cards with the same slug replace earlier ones. */
export function buildIndex(cards: Iterable<ApiCard>): IndexEntry[] {
  const bySlug = new Map<string, IndexEntry>();
  for (const card of cards) bySlug.set(card.slug, indexEntry(card));
  return [...bySlug.values()].sort((a, b) => a.n.localeCompare(b.n));
}
