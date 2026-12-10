#!/usr/bin/env node
// Downloads every Grand Archive card from the official API (api.gatcg.com)
// and writes a compact name index used for on-device OCR matching.
//
//   node scripts/build-card-index.mjs
//
// Output: src/data/card-index.json
//   [{ n: name, s: slug, d: defaultEditionUuid, t: types, el: element, cl: classes, co: cost,
//      e: [[setPrefix, collectorNumber, editionUuid, rarity, foilOnly?, noFoil?, special?], ...] }]
// foilOnly is 1 for editions printed only as foils (the API has foil data but no nonfoil data, or
//   lists only foil print runs).
// noFoil is 1 for editions the API lists only nonfoil print runs for.
// special names the edition's special foil print, e.g. "Aurora Curio" or "Quicksilver" (a FOIL
//   circulation variant described as "… Foil"; at most one per edition, same image as the edition).
// Trailing fields that don't apply are left out; earlier ones are 0 when a later one is set.
// The fields are built by server/src/card-index.ts, which the server also uses to match prices.
// Edition images are always /cards/images/<editionUuid>.jpg (checked below), so no URLs are stored.

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildIndex } from '../server/src/card-index.ts';

const API = 'https://api.gatcg.com';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'card-index.json');

async function getPage(page) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/cards/search?page=${page}&page_size=50`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const first = await getPage(1);
const pages = [first];
for (let p = 2; p <= first.total_pages; p++) {
  process.stdout.write(`\rpage ${p}/${first.total_pages}`);
  pages.push(await getPage(p));
}
process.stdout.write('\n');

const imageMismatches = [];
const cards = [];
for (const page of pages) {
  for (const card of page.data) {
    for (const ed of card.editions ?? []) {
      if (ed.image !== `/cards/images/${ed.uuid}.jpg`) imageMismatches.push(`${card.slug} ${ed.uuid} ${ed.image}`);
    }
    cards.push(card);
  }
}

if (imageMismatches.length) {
  console.error(`${imageMismatches.length} edition images do not follow /cards/images/<uuid>.jpg:`, imageMismatches.slice(0, 5));
  process.exit(1);
}

const index = buildIndex(cards);
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(index));
console.log(`wrote ${index.length} cards (API reports ${first.total_cards}) to ${OUT}`);
