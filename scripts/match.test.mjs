// Run: npm test   (uses Node's built-in test runner and TypeScript type stripping)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { matchCards, searchByName, findCollectorCodes } from '../src/lib/match.ts';

const index = createRequire(import.meta.url)('../src/data/card-index.json');

// Simulated OCR output of a photo of a card: name at the top, noise below.
const ocr = (...texts) => texts.map((text, i) => ({ text, y: i / texts.length }));

test('exact name on the top line', () => {
  const [top] = matchCards(ocr('Lorraine, Arclight Saber', 'CHAMPION - WARRIOR HUMAN', 'LV 1'), index);
  assert.equal(top.slug, 'lorraine-arclight-saber');
});

test('OCR typos still match', () => {
  const [top] = matchCards(ocr('Lorralne, Arcl1ght Sabcr', 'some effect text here'), index);
  assert.equal(top.slug, 'lorraine-arclight-saber');
  assert.ok(top.score > 0.75, `score ${top.score}`);
});

test('name wrapped across two lines', () => {
  const [top] = matchCards(ocr('Lorraine,', 'Arclight Saber', 'CHAMPION'), index);
  assert.equal(top.slug, 'lorraine-arclight-saber');
});

test('collector code picks the edition', () => {
  const [top] = matchCards(ocr('Lorraine, Arclight Saber', 'Illus. 十尾', 'PRD 010'), index);
  assert.equal(top.slug, 'lorraine-arclight-saber');
  const ed = index.find((c) => c.s === top.slug).e.find((e) => e[2] === top.editionUuid);
  assert.deepEqual([ed[0], ed[1]], ['PRD', '010']);
});

test('noise only gives no confident match', () => {
  const res = matchCards(ocr('qzxv wpt', '12 34'), index);
  assert.ok(res.length === 0 || res[0].score < 0.7);
});

test('manual search', () => {
  // names that start with the query come first, then names that contain it
  const slugs = searchByName('arclight', index).map((c) => c.s);
  assert.ok(slugs.includes('lorraine-arclight-saber'));
  const starts = slugs.map((s) => index.find((c) => c.s === s).n.toLowerCase().startsWith('arclight'));
  assert.deepEqual(starts, [...starts].sort((a, b) => b - a));
  assert.equal(searchByName('lorraine arc', index)[0].s, 'lorraine-arclight-saber');
});

test('collector code parsing', () => {
  assert.deepEqual(findCollectorCodes([{ text: 'DOA Alter • EN-242 U' }]), [{ line: 'DOAALTEREN242U', number: '242', after: 'U' }]);
  // rarity glued to the number and the illustrator, as Vision often returns it
  assert.equal(findCollectorCodes([{ text: 'DOAAlter•E-016CSRillust:' }])[0].after, 'CSRILLUST');
});

// Allen, Beast Beckoner: DOA Alter 016 is printed both as a common and as a CSR.
const allenEdition = (...footer) => {
  const [top] = matchCards(ocr('Allen, Beast Beckoner', 'Champion', ...footer), index);
  assert.equal(top.slug, 'allen-beast-beckoner');
  return index.find((c) => c.s === top.slug).e.find((e) => e[2] === top.editionUuid)?.slice(0, 4);
};

test('rarity after the number tells a CSR from the common with the same number', () => {
  assert.deepEqual(allenEdition('DOA Alter • EN-016 CSR'), ['DOA Alter', '016', 'gd5jc6gnbb', 7]);
  assert.deepEqual(allenEdition('DOA Alter • EN-016 C'), ['DOA Alter', '016', 'c18c9htu9a', 1]);
  assert.deepEqual(allenEdition('DOAAlter•E-016CSRillust:'), ['DOA Alter', '016', 'gd5jc6gnbb', 7]);
});

const edition = (name, slug, ...footer) => {
  const top = matchCards(ocr(name, ...footer), index).find((m) => m.slug === slug);
  return index.find((c) => c.s === slug).e.find((e) => e[2] === top.editionUuid)?.slice(0, 2);
};

test('the variant letter after the number picks the variant', () => {
  assert.deepEqual(edition('Break Apart', 'break-apart', 'RDOPD • EN-048A C'), ['RDOPD', '048A']);
  assert.deepEqual(edition('Break Apart', 'break-apart', 'RDOPD • EN-048C C'), ['RDOPD', '048C']);
  assert.deepEqual(edition('Break Apart', 'break-apart', 'RDOPD•E-048CCillust'), ['RDOPD', '048C']);
  // the plain edition wins when no variant letter was read
  assert.deepEqual(edition('Dungeon Guide', 'dungeon-guide', 'DOAp • EN-038 R'), ['DOAp', '038']);
  assert.deepEqual(edition('Dungeon Guide', 'dungeon-guide', 'DOAp • EN-038KS R'), ['DOAp', '038KS']);
});

test('a nonfoil edition and its foil-only twin with the same text: the nonfoil is picked', () => {
  assert.deepEqual(edition('Lorraine, Spirit Ruler', 'lorraine-spirit-ruler', 'RDOPD • EN-009 C'), ['RDOPD', '009']);
  const uuid = (slug, ...footer) => matchCards(ocr(slug, ...footer), index).find((m) => m.slug === slug.toLowerCase().replace(/[^a-z]+/g, '-'))?.editionUuid;
  assert.equal(uuid('Lorraine, Spirit Ruler', 'RDOPD • EN-009 C'), 'phAY1dRJRx');
  assert.equal(uuid('Arisanna, Astral Zenith', 'RDOPD • EN-006 C'), 'uyyfg61EiQ');
  assert.equal(uuid('Powercell', 'MRC • EN-064 C'), 'dxkwmp7pxt');
  assert.equal(uuid('Powercell', 'EN-064 C'), 'dxkwmp7pxt'); // set name unreadable
});

test('cards sharing a name are told apart by the classes on the type line', () => {
  const [top] = matchCards(ocr('Nameless Champion', 'CHAMPION - MAGE RANGER', 'PRDDP • EN-001 C'), index);
  assert.equal(top.slug, 'nameless-champion-mr');
  const [other] = matchCards(ocr('Nameless Champion', 'CHAMPION - GUARDIAN WARRIOR'), index);
  assert.equal(other.slug, 'nameless-champion-gw');
});

test('rarity alone can pick the edition when the set name is unreadable', () => {
  assert.deepEqual(allenEdition('EN-016 CSR'), ['DOA Alter', '016', 'gd5jc6gnbb', 7]);
  // two commons share 016 (DOA Alter and DOA 1st): not enough to choose
  assert.equal(allenEdition('EN-016 C'), undefined);
});

test('real footer format picks the right edition', () => {
  const [top] = matchCards(ocr('Arcane Sight', 'Action - Mage Spell', 'Draw a card.', 'DOA Alter • EN-242 U • illust: 道漫'), index);
  assert.equal(top.slug, 'arcane-sight');
  const ed = index.find((c) => c.s === top.slug).e.find((e) => e[2] === top.editionUuid);
  assert.deepEqual([ed[0], ed[1]], ['DOA Alter', '242']);
});

test('misread footer digits still pick the edition', () => {
  // Real Vision output from the iOS Simulator on a 500px-wide card image.
  const [top] = matchCards(ocr('Arcane Sight', 'COST', 'Draw a card.', 'DOAAlter•E-2A2Uillust:'), index);
  const ed = index.find((c) => c.s === top.slug).e.find((e) => e[2] === top.editionUuid);
  assert.deepEqual([ed[0], ed[1]], ['DOA Alter', '242']);
});

test('one wrong digit without a readable set name is not trusted', () => {
  const [top] = matchCards(ocr('Arcane Sight', 'EN-243'), index);
  assert.equal(top.editionUuid, undefined);
});

test('matching is fast enough for a phone', () => {
  const lines = ocr(...Array.from({ length: 30 }, (_, i) => `random effect text line ${i} with words`), 'Lorraine, Arclight Saber');
  const t = performance.now();
  matchCards(lines, index);
  const ms = performance.now() - t;
  assert.ok(ms < 1500, `${ms}ms`);
  console.log(`  30-line match took ${ms.toFixed(0)}ms`);
});

// The Eternal Kingdom: ALC 089 and ALC Alter 089 share a number; OCR sometimes reads the set
// name as its own line, apart from "EN-089".
test('a set name read on its own line still picks the Alter edition', () => {
  const label = (...texts) => matchCards([{ text: 'The Eternal Kingdom', y: 0.05 }, ...texts.map((text) => ({ text, y: 0.95 }))], index)[0].editionLabel;
  assert.equal(label('ALC Alter • EN-089 UR'), 'ALC Alter 089');
  assert.equal(label('ALC Alter', 'EN-089 UR'), 'ALC Alter 089');
  assert.equal(label('ALC • EN-089 UR'), 'ALC 089');
});

// Tonoris, Might of Humanity: ALC 013 (C) and the signed ALC 1st 013A / 013B (CSR). "1st" is
// often read as "Ist" or "lst".
test('"ALC 1st" read as "ALC Ist" still picks the 1st edition, and CSR rules out the common', () => {
  const label = (footer) => matchCards([{ text: 'Tonoris, Might of Humanity', y: 0.05 }, { text: footer, y: 0.95 }], index)[0].editionLabel;
  assert.equal(label('ALC 1st • EN-013A CSR • illust:'), 'ALC 1st 013A');
  assert.equal(label('ALC Ist • EN-013A CSR • illust:'), 'ALC 1st 013A');
  assert.equal(label('ALC lst • EN-013B CSR'), 'ALC 1st 013B');
  assert.equal(label('ALC • EN-013 C'), 'ALC 013');
});

test('a footer whose number no edition has is reported as an unknown edition', () => {
  const [top] = matchCards(ocr('Shieldroid', 'Ally - Automaton', 'P26 • EN-078 PR', 'illust: Kaze'), index);
  assert.equal(top.slug, 'shieldroid');
  assert.equal(top.editionUuid, undefined);
  assert.equal(top.unknownEdition, 'P26 078');
});

test('a matched edition is not reported as unknown', () => {
  const [top] = matchCards(ocr('Shieldroid', 'PRDSD • EN-032 PR'), index);
  assert.equal(top.editionLabel, 'PRDSD 032');
  assert.equal(top.unknownEdition, undefined);
});

// Apple Vision output from photos of sleeved P26 event promos (2026-12-05): the set and number
// in the footer were too small to read, but the CPR rarity was.
test('a collector rarity no edition has is reported as an unknown edition', () => {
  const [orb] = matchCards(ocr(...["Enfeebling Orb", "COST", "NORM", "SJ5", "\"Pretty ball! I wonder what this does...", "Regalia Item - Cleric Bauble", "Banish Enfeebling Orb: Target opponent puts", "two cards from their hand into their memory.", "2026 Weebs of", "CPR • Iust Gyool? Regional (3)"]), index);
  assert.equal(orb.slug, 'enfeebling-orb');
  assert.equal(orb.editionUuid, undefined);
  assert.equal(orb.unknownEdition, 'CPR');
  const [missile] = matchCards(ocr(...["Refracting Miss", "COST", "WATER", "S5C", "\"I will surpass you. Just you watch, Jie-jie.", "Action -Mage Spell", "Deal damage to target unit equal to the amount of", "Fractal objects you control plus 1.", "Floating Memory", "Fast", "2026 Weebs of the Shore", "3 Store Championship (2)", "CРК:"]), index);
  assert.equal(missile.slug, 'refracting-missile');
  assert.equal(missile.unknownEdition, 'CPR');
});

// Icebound Slam (MRC 117 SR, P26 065 CPR) once came back as "CSR" while its footer was being read.
test('a stray CSR next to one of the card\'s own numbers is not reported as unknown', () => {
  const [top] = matchCards(ocr('Icebound Slam', 'Attack - Guardian Attack', 'MRC • EN-117 CSR • Illust:'), index);
  assert.equal(top.slug, 'icebound-slam');
  assert.equal(top.unknownEdition, undefined);
});

test('a collector rarity the card has an edition of is not reported as unknown', () => {
  const card = index.find((c) => c.e.some((e) => e[3] === 7));
  const [top] = matchCards(ocr(card.n, 'CSR • illust: someone'), index);
  assert.equal(top.slug, card.s);
  assert.equal(top.unknownEdition, undefined);
});
