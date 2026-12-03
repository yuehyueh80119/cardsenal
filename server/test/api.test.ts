// End-to-end: the app's own HTTP client (src/lib/backend/api.ts) against this server,
// running on PGlite (real PostgreSQL compiled to WebAssembly, in memory).
// Run: npm test  (in server/)

import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { createApiBackend } from '../../src/lib/backend/api.ts';
import { clientIp, createApp } from '../src/app.ts';
import { applySchema, type Db } from '../src/db.ts';

function pgliteDb(pg: PGlite): Db {
  return {
    query: async (text, params) => pg.query(text, params) as never,
    transaction: (fn) => pg.transaction((tx) => fn({ query: async (text, params) => tx.query(text, params) as never })),
    exec: async (sql) => void (await pg.exec(sql)),
    close: () => pg.close(),
  };
}

let server: Server;
let base: string;
let clock = Date.parse('2026-12-02T00:00:00Z');
const sent = new Map<string, string>(); // email → last code "emailed"

before(async () => {
  const db = pgliteDb(new PGlite());
  await applySchema(db);
  await applySchema(db); // must be safe to run on every start
  server = createServer(
    createApp({
      db,
      sendCode: async (to, code) => void sent.set(to, code),
      review: { email: 'review@example.com', code: '424242' },
      now: () => clock,
    }),
  );
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const api = () => createApiBackend(base);
const card = (slug: string, uuid: string, extra: Record<string, unknown> = {}) => ({
  key: `${slug}:${uuid}${extra.foil ? ':foil' : ''}`,
  slug,
  name: slug,
  editionUuid: uuid,
  editionLabel: 'AMB 111',
  rarity: 'U',
  image: `/cards/images/${uuid}.jpg`,
  addedAt: 1764633600123,
  ...extra,
});

async function signIn(email: string) {
  await api().requestCode(email);
  const code = sent.get(email);
  assert.ok(code);
  clock += 61_000; // past the resend cooldown for the next test
  return api().verifyCode(email, code);
}

test('health check', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
});

test('email code sign-in creates the account once', async () => {
  const email = 'Player@Example.com ';
  await api().requestCode(email.trim());
  await assert.rejects(api().requestCode('player@example.com'), /60 秒/); // resend cooldown
  const code = sent.get('player@example.com')!;
  await assert.rejects(api().verifyCode('player@example.com', code === '000000' ? '111111' : '000000'), /不正確/);
  const s1 = await api().verifyCode('player@example.com', code);
  assert.equal(s1.user.email, 'player@example.com');
  assert.equal(s1.user.displayName, 'player');
  await assert.rejects(api().verifyCode('player@example.com', code), /過期/); // codes are single use

  clock += 61_000;
  const s2 = await signIn('player@example.com');
  assert.equal(s2.user.id, s1.user.id);
  assert.notEqual(s2.token, s1.token);
});

test('wrong codes lock the code after 5 tries', async () => {
  await api().requestCode('brute@example.com');
  const code = sent.get('brute@example.com')!;
  const wrong = code === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) await assert.rejects(api().verifyCode('brute@example.com', wrong), /不正確/);
  await assert.rejects(api().verifyCode('brute@example.com', code), /次數太多/);
  clock += 61_000;
});

test('codes expire after 10 minutes', async () => {
  await api().requestCode('late@example.com');
  clock += 11 * 60_000;
  await assert.rejects(api().verifyCode('late@example.com', sent.get('late@example.com')!), /過期/);
});

test('sync: merge restores the cloud copy, push replaces it, foils kept apart', async () => {
  const { token } = await signIn('sync@example.com');
  const phoneA = {
    inventory: [
      { ...card('lavasoul-tiger', 'u1'), quantity: 2 },
      { ...card('lavasoul-tiger', 'u1', { foil: true }), quantity: 1 },
    ],
    wishlist: [card('abnegation', 'u9', { foil: true })],
  };
  const first = await api().sync(token, 'merge', phoneA as never);
  assert.equal(first.inventory.length, 2);
  assert.equal(first.inventory.find((i) => i.foil)?.key, 'lavasoul-tiger:u1:foil');
  assert.equal(first.inventory[0].addedAt, 1764633600123); // epoch ms survive exactly
  assert.equal(first.wishlist[0].foil, true);

  // Reinstalled phone: has 1 normal tiger + a new card, signs in → merge.
  const phoneB = { inventory: [{ ...card('lavasoul-tiger', 'u1'), quantity: 1 }, { ...card('arcane-sight', 'u2'), quantity: 3 }], wishlist: [] };
  const merged = await api().sync(token, 'merge', phoneB as never);
  const qty = Object.fromEntries(merged.inventory.map((i) => [i.key, i.quantity]));
  assert.deepEqual(qty, { 'lavasoul-tiger:u1': 2, 'lavasoul-tiger:u1:foil': 1, 'arcane-sight:u2': 3 });
  assert.equal(merged.wishlist.length, 1);

  // Push: device copy replaces the cloud.
  const pushed = await api().sync(token, 'push', { inventory: [{ ...card('arcane-sight', 'u2'), quantity: 4 }], wishlist: [] } as never);
  assert.deepEqual(
    pushed.inventory.map((i) => [i.key, i.quantity]),
    [['arcane-sight:u2', 4]],
  );
  assert.equal(pushed.wishlist.length, 0);
  assert.ok(Date.parse(pushed.syncedAt));
});

test('sync rejects malformed data', async () => {
  const { token } = await signIn('bad@example.com');
  const wrongKey = { ...card('a', 'u1'), key: 'something-else', quantity: 1 };
  await assert.rejects(api().sync(token, 'push', { inventory: [wrongKey], wishlist: [] } as never), /key/);
  const zero = { ...card('a', 'u1'), quantity: 0 };
  await assert.rejects(api().sync(token, 'push', { inventory: [zero], wishlist: [] } as never), /數量/);
});

test('profile update, sign-in required, account deletion', async () => {
  const { token } = await signIn('me@example.com');
  const user = await api().updateProfile(token, { displayName: '  小明  ' });
  assert.equal(user.displayName, '小明');
  await assert.rejects(api().updateProfile(token, { displayName: '   ' }), /空/);
  await assert.rejects(api().updateProfile('not-a-token', { displayName: 'x' }), /登入/);

  await api().sync(token, 'push', { inventory: [{ ...card('a', 'u1'), quantity: 1 }], wishlist: [] } as never);
  await api().deleteAccount(token);
  await assert.rejects(api().sync(token, 'push', { inventory: [], wishlist: [] } as never), /登入/);

  // Signing up again starts empty.
  const again = await signIn('me@example.com');
  const cloud = await api().sync(again.token, 'merge', { inventory: [], wishlist: [] } as never);
  assert.equal(cloud.inventory.length, 0);
});

test('App Store review login uses the fixed code', async () => {
  sent.clear();
  await api().requestCode('review@example.com');
  assert.equal(sent.size, 0);
  const s = await api().verifyCode('review@example.com', '424242');
  assert.equal(s.user.email, 'review@example.com');
});

test('CORS: preflight and responses carry the allow headers', async () => {
  const pre = await fetch(`${base}/sync`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://cardsenal.pages.dev', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  assert.match(pre.headers.get('access-control-allow-headers') ?? '', /Authorization/);
  const res = await fetch(`${base}/health`, { headers: { Origin: 'https://cardsenal.pages.dev' } });
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('CORS: an allow-list only answers listed origins', async () => {
  const db = { query: async () => ({ rows: [] }) } as unknown as Db;
  const s = createServer(createApp({ db, sendCode: async () => {}, corsOrigins: ['https://cardsenal.app'] }));
  await new Promise<void>((r) => s.listen(0, r));
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/health`;
  try {
    const ok = await fetch(url, { headers: { Origin: 'https://cardsenal.app' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://cardsenal.app');
    const no = await fetch(url, { headers: { Origin: 'https://evil.example' } });
    assert.equal(no.headers.get('access-control-allow-origin'), null);
  } finally {
    s.close();
  }
});

test('client IP: forged X-Forwarded-For entries are ignored', () => {
  const req = (headers: Record<string, string>) => ({ headers, socket: { remoteAddress: '10.0.0.1' } }) as never;
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' })), '203.0.113.9');
  assert.equal(clientIp(req({})), '10.0.0.1');
  assert.equal(clientIp(req({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '172.70.0.1' }), 'cf-connecting-ip'), '198.51.100.7');
  assert.equal(clientIp(req({ 'x-forwarded-for': '172.70.0.1' }), 'cf-connecting-ip'), '172.70.0.1');
});
