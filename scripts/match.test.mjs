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
  assert.equal(searchByName('arclight', index)[0].s, 'lorraine-arclight-saber');
});

test('collector code parsing', () => {
  assert.deepEqual(findCollectorCodes([{ text: 'DOA Alter • EN-242 U' }]), [{ line: 'DOAALTEREN242U', number: '242' }]);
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
