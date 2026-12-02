// Matches TCGplayer products (as exported by tcgcsv.com) to the editions in our card index.
// Used by build-prices.mjs; kept separate so scripts/tcg-match.test.mjs can test it offline.
//
// TCGplayer groups (sets) don't use the same codes as the official API ("AMB1E" vs "AMB"),
// so each of our set prefixes is mapped to the group where most of its cards are found by
// name + collector number. Inside that group a card is matched by name + number, then rarity.

const RARITY_NAMES = {
  1: 'common',
  2: 'uncommon',
  3: 'rare',
  4: 'super rare',
  5: 'ultra rare',
  6: 'promo',
  7: 'collector super rare',
  8: 'collector ultra rare',
  9: 'collector promo',
};

// Special treatments that our editions don't distinguish; only used if nothing else fits.
const VARIANT_TAG = /curio foil|extended art|nationals qualifier/i;

export const normName = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s*\/\/.*$/, "") // double-faced: "Front // Back"
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');

/** "005B" → "5b", "014" → "14" */
export const normNumber = (s) => String(s ?? '').trim().toLowerCase().replace(/^0+(?=\w)/, '');

/**
 * @param index card index entries ({ n, s, e: [[prefix, number, uuid, rarity]] })
 * @param groups [{ groupId, abbr, products: [{ id, name, num, rar }] }]
 * @returns { matches: Map<editionUuid, productId>, prefixGroups: Map<prefix, groupId>, unmatched: [...] }
 */
export function matchProducts(index, groups) {
  // name|number → [{ groupId, product }]
  const byKey = new Map();
  for (const g of groups) {
    for (const p of g.products) {
      if (!p.num) continue; // sealed product
      const key = `${normName(p.name)}|${normNumber(p.num)}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ groupId: g.groupId, product: p });
    }
  }

  // Vote: which group holds most of a prefix's cards?
  const votes = new Map(); // prefix → Map<groupId, count>
  for (const card of index) {
    for (const [prefix, number] of card.e) {
      const hits = byKey.get(`${normName(card.n)}|${normNumber(number)}`) ?? [];
      if (!votes.has(prefix)) votes.set(prefix, new Map());
      const v = votes.get(prefix);
      for (const gid of new Set(hits.map((h) => h.groupId))) v.set(gid, (v.get(gid) ?? 0) + 1);
    }
  }
  const prefixGroups = new Map();
  for (const [prefix, v] of votes) {
    const best = [...v].sort((a, b) => b[1] - a[1])[0];
    if (best) prefixGroups.set(prefix, best[0]);
  }

  const matches = new Map();
  const unmatched = [];
  for (const card of index) {
    for (const [prefix, number, uuid, rarity] of card.e) {
      const hits = byKey.get(`${normName(card.n)}|${normNumber(number)}`) ?? [];
      const gid = prefixGroups.get(prefix);
      let pool = hits.filter((h) => h.groupId === gid);
      // Not in the set's usual group (e.g. promos split across groups): accept a unique hit elsewhere.
      if (!pool.length && new Set(hits.map((h) => h.groupId)).size === 1) pool = hits;
      const chosen = pick(pool.map((h) => h.product), rarity);
      if (chosen) matches.set(uuid, chosen.id);
      else unmatched.push({ name: card.n, prefix, number, rarity, candidates: hits.length });
    }
  }
  return { matches, prefixGroups, unmatched };
}

function pick(products, rarity) {
  if (products.length <= 1) return products[0];
  const want = RARITY_NAMES[rarity];
  const plain = products.filter((p) => !VARIANT_TAG.test(p.name));
  const ranked = (plain.length ? plain : products).filter((p) => (p.rar ?? '').toLowerCase() === want);
  if (ranked.length >= 1) return ranked[0];
  return plain.length === 1 ? plain[0] : undefined;
}
