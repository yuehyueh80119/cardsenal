// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeInventory, mergeWishlist } from '../src/lib/backend/merge.ts';

const item = (key, quantity, addedAt) => ({ key, slug: key.split(':')[0], name: key, editionUuid: key.split(':')[1], editionLabel: 'X 001', rarity: 'C', image: '', quantity, addedAt });
const wish = (key, addedAt) => { const { quantity: _, ...w } = item(key, 1, addedAt); return w; };

test('same edition on both sides keeps the larger quantity, not the sum', () => {
  const merged = mergeInventory([item('a:1', 2, 100)], [item('a:1', 3, 50)]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, 3);
  assert.equal(merged[0].addedAt, 50);
});

test('restoring onto an empty device brings everything back', () => {
  const cloud = [item('a:1', 1, 1), item('b:2', 4, 2)];
  assert.deepEqual(mergeInventory(cloud, []).map((i) => i.key).sort(), ['a:1', 'b:2']);
});

test('items from both sides are kept, newest first', () => {
  const merged = mergeInventory([item('a:1', 1, 10)], [item('b:2', 1, 20)]);
  assert.deepEqual(merged.map((i) => i.key), ['b:2', 'a:1']);
});

test('wishlist keeps both sides; the same edition keeps the larger wanted quantity', () => {
  const merged = mergeWishlist([wish('a:1', 1), { ...wish('c:3', 2), quantity: 3 }], [{ ...wish('c:3', 5), quantity: 2 }]);
  assert.deepEqual(merged.map((w) => w.key), ['c:3', 'a:1']);
  assert.equal(merged[0].quantity, 3);
  assert.equal(merged[0].addedAt, 2);
});

test('wishlist rows saved without a quantity count as 1', () => {
  const merged = mergeWishlist([wish('a:1', 1)], [{ ...wish('a:1', 1), quantity: 2 }]);
  assert.equal(merged[0].quantity, 2);
});
