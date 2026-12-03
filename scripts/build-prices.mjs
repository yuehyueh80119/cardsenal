#!/usr/bin/env node
// Downloads TCGplayer prices for Grand Archive from tcgcsv.com (a free daily mirror of
// TCGplayer's catalog) and writes them, keyed by our edition uuids, into the app.
//
//   npm run build-prices        (run build-index first if the card index is out of date)
//
// tcgcsv.com asks apps not to call it from user-facing clients, so the app never does:
// it reads the snapshot written here. Later the member server can run this daily instead.
// About 115 requests; tcgcsv only updates once a day, so there's no point running it more often.
//
// Output: src/data/prices.json
//   { updatedAt: ISO, p: { [editionUuid]: [tcgplayerProductId, normalUsd|null, foilUsd|null] },
//     s: { [editionUuid]: [tcgplayerProductId, usd|null] } }   ← the edition's special foil (Curio)
// Prices are TCGplayer "market price" (falling back to mid price), in US dollars.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { matchProducts } from './tcg-match.mjs';

const BASE = 'https://tcgcsv.com/tcgplayer';
const CATEGORY = 74; // Grand Archive
const HEADERS = { 'User-Agent': 'cardsenal-price-sync/1.0' }; // tcgcsv blocks generic user agents
const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { text = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    await sleep(150); // be polite: tcgcsv throttles fast clients
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return text ? (await res.text()).trim() : (await res.json()).results;
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}

const updatedAt = new Date(await get(`${BASE}/../last-updated.txt`, { text: true })).toISOString();
const index = JSON.parse(await readFile(join(DATA, 'card-index.json'), 'utf8'));

const groupList = await get(`${BASE}/${CATEGORY}/groups`);
const groups = [];
const prices = new Map(); // productId → { Normal, Foil }
for (const [i, g] of groupList.entries()) {
  process.stdout.write(`\rset ${i + 1}/${groupList.length}`);
  const products = await get(`${BASE}/${CATEGORY}/${g.groupId}/products`);
  groups.push({
    groupId: g.groupId,
    abbr: g.abbreviation,
    products: products.map((p) => ({
      id: p.productId,
      name: p.name,
      num: p.extendedData?.find((e) => e.name === 'Number')?.value,
      rar: p.extendedData?.find((e) => e.name === 'Rarity')?.value,
    })),
  });
  for (const pr of await get(`${BASE}/${CATEGORY}/${g.groupId}/prices`)) {
    const usd = pr.marketPrice ?? pr.midPrice;
    if (usd == null) continue;
    if (!prices.has(pr.productId)) prices.set(pr.productId, {});
    prices.get(pr.productId)[pr.subTypeName] = Math.round(usd * 100) / 100;
  }
}
process.stdout.write('\n');

const { matches, unmatched, specials } = matchProducts(index, groups);
const p = {};
let priced = 0;
for (const [uuid, productId] of matches) {
  const { Normal = null, Foil = null } = prices.get(productId) ?? {};
  p[uuid] = [productId, Normal, Foil];
  if (Normal != null || Foil != null) priced++;
}

const s = {};
for (const [uuid, productId] of specials) {
  const { Normal = null, Foil = null } = prices.get(productId) ?? {};
  s[uuid] = [productId, Foil ?? Normal];
}

await writeFile(join(DATA, 'prices.json'), JSON.stringify({ updatedAt, p, s }));
const specialCount = index.reduce((n, c) => n + c.e.filter((e) => e[6]).length, 0);
console.log(`special foils: ${specials.size}/${specialCount} matched, ${Object.values(s).filter((v) => v[1] != null).length} with a price`);
const total = index.reduce((n, c) => n + c.e.length, 0);
console.log(`matched ${matches.size}/${total} editions to TCGplayer products, ${priced} with a price (data from ${updatedAt})`);
if (unmatched.length) {
  console.log(`not on TCGplayer or not matched (${unmatched.length}), e.g.:`);
  for (const u of unmatched.slice(0, 8)) console.log(`  ${u.prefix} ${u.number} ${u.name}`);
}
