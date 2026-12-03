// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffCollection, enqueue } from '../src/lib/backend/changes.ts';

const item = (key, quantity = 1) => ({ key, slug: key.split(':')[0], name: key, editionUuid: key.split(':')[1], editionLabel: 'X 001', rarity: 'C', image: '', quantity, addedAt: 1 });
const wish = (key) => { const { quantity: _, ...w } = item(key); return w; };
const empty = { inventory: [], wishlist: [] };
const short = (changes) => changes.map((c) => `${c.list} ${c.op} ${c.op === 'put' ? `${c.item.key}${c.item.quantity ? `×${c.item.quantity}` : ''}` : c.op === 'delete' ? c.key : ''}`.trim());

test('diff: added, changed and removed cards become put and delete calls', () => {
  const prev = { inventory: [item('a:1'), item('b:1', 2)], wishlist: [wish('w:1')] };
  const next = { inventory: [item('b:1', 3), item('c:1')], wishlist: [wish('w:1')] };
  assert.deepEqual(short(diffCollection(prev, next)), ['inventory delete a:1', 'inventory put b:1×3', 'inventory put c:1×1']);
});

test('diff: nothing changed → no calls', () => {
  const c = { inventory: [item('a:1')], wishlist: [wish('w:1')] };
  assert.deepEqual(diffCollection(c, structuredClone(c)), []);
});

test('diff: emptying a list of several cards is one clear call', () => {
  const prev = { inventory: [item('a:1'), item('b:1')], wishlist: [wish('w:1')] };
  assert.deepEqual(short(diffCollection(prev, empty)), ['inventory clear', 'wishlist delete w:1']);
});

test('queue: a later change to the same card replaces the waiting one', () => {
  let q = enqueue([], [{ list: 'inventory', op: 'put', item: item('a:1', 1) }]);
  q = enqueue(q, [{ list: 'inventory', op: 'put', item: item('a:1', 2) }]);
  q = enqueue(q, [{ list: 'wishlist', op: 'put', item: wish('a:1') }]); // other list: kept apart
  assert.deepEqual(short(q), ['inventory put a:1×2', 'wishlist put a:1']);
  q = enqueue(q, [{ list: 'inventory', op: 'delete', key: 'a:1' }]);
  assert.deepEqual(short(q), ['wishlist put a:1', 'inventory delete a:1']);
});

test('queue: clear drops what was waiting for that list, later puts come after it', () => {
  let q = enqueue([], [
    { list: 'inventory', op: 'put', item: item('a:1') },
    { list: 'inventory', op: 'put', item: item('b:1') },
    { list: 'wishlist', op: 'put', item: wish('w:1') },
  ]);
  q = enqueue(q, [{ list: 'inventory', op: 'clear' }]);
  q = enqueue(q, [{ list: 'inventory', op: 'put', item: item('c:1') }]);
  assert.deepEqual(short(q), ['wishlist put w:1', 'inventory clear', 'inventory put c:1×1']);
});
