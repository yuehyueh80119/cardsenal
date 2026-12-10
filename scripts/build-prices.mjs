#!/usr/bin/env node
// Downloads TCGplayer prices for Grand Archive from tcgcsv.com (a free daily mirror of
// TCGplayer's catalog) and writes them, keyed by our edition uuids, into the app.
//
//   npm run build-prices        (run build-index first if the card index is out of date)
//
// This is the snapshot bundled in the app for offline first launches; once online the app reads
// the server's daily copy (GET /prices, server/src/prices.ts), built by the same code
// (server/src/tcg-prices.ts). tcgcsv asks apps not to call it directly, so the app never does.
//
// Output: src/data/prices.json
//   { updatedAt: ISO, p: { [editionUuid]: [tcgplayerProductId, normalUsd|null, foilUsd|null] },
//     s: { [editionUuid]: [tcgplayerProductId, usd|null] } }   ← the edition's special foil (Curio)
// Prices are TCGplayer "market price" (falling back to mid price), in US dollars.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchTcgPrices } from '../server/src/tcg-prices.ts';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');

const index = JSON.parse(await readFile(join(DATA, 'card-index.json'), 'utf8'));
const { file, stats } = await fetchTcgPrices(index, { progress: (i, n) => process.stdout.write(`\rset ${i}/${n}`) });
process.stdout.write('\n');

await writeFile(join(DATA, 'prices.json'), JSON.stringify(file));
console.log(`special foils: ${stats.specials}/${stats.specialCount} matched, ${Object.values(file.s).filter((v) => v[1] != null).length} with a price`);
console.log(`matched ${stats.matched}/${stats.editions} editions to TCGplayer products, ${stats.priced} with a price (data from ${file.updatedAt})`);
if (stats.unmatched.length) {
  console.log(`not on TCGplayer or not matched (${stats.unmatched.length}), e.g.:`);
  for (const u of stats.unmatched.slice(0, 8)) console.log(`  ${u.prefix} ${u.number} ${u.name}`);
}
