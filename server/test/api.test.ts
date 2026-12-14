// End-to-end: the app's own HTTP client (src/lib/backend/api.ts) against this server,
// running on PGlite (real PostgreSQL compiled to WebAssembly, in memory).
// Run: npm test  (in server/)

import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inflateRawSync } from 'node:zlib';
import { after, before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import sharp from 'sharp';

import { createApiBackend } from '../../src/lib/backend/api.ts';
import { clientIp, createApp } from '../src/app.ts';
import { createCatalog, type Catalog } from '../src/catalog.ts';
import { createPrices, type Prices } from '../src/prices.ts';
import type { PriceFile } from '../src/tcg-prices.ts';
import { applySchema, type Db } from '../src/db.ts';
import type { Mail } from '../src/mailer.ts';
import { zip } from '../src/xlsx.ts';
import { openApiSpec } from '../src/openapi.ts';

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
const sentLang = new Map<string, string | undefined>(); // email → language of that email
const mails: Mail[] = []; // other mail (exports)

// A fake official API (api.gatcg.com): three cards over two search pages, and one 500×700 image.
const upstreamCards = ['lavasoul-tiger', 'academy-attendant', 'abiding-figures'].map((slug) => ({ slug, name: slug, version: 1 }));
const upstreamCalls: string[] = [];
let upstreamImage: Buffer;
let catalog: Catalog;
const fakeUpstream = (async (url: string | URL) => {
  const { pathname, searchParams } = new URL(url);
  upstreamCalls.push(pathname);
  const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  if (pathname === '/cards/search') {
    const page = Number(searchParams.get('page'));
    return json({ data: page === 1 ? upstreamCards.slice(0, 2) : upstreamCards.slice(2), total_pages: 2 });
  }
  const card = /^\/cards\/([^/]+)$/.exec(pathname);
  if (card) {
    const found = upstreamCards.find((c) => c.slug === card[1]);
    return found ? json(found) : new Response('{}', { status: 404 });
  }
  if (pathname === '/cards/images/30j57myje7.jpg') return new Response(new Uint8Array(upstreamImage));
  return new Response('', { status: 404 });
}) as typeof fetch;

// A fake tcgcsv.com: its "last updated" time and the snapshot a full download would produce.
let tcgLatest = '2026-12-01T20:00:00.000Z';
const tcgDownloads: number[] = []; // index size (cards) of each full download
let prices: Prices;

before(async () => {
  const db = pgliteDb(new PGlite());
  await applySchema(db);
  await applySchema(db); // must be safe to run on every start
  upstreamImage = await sharp({ create: { width: 500, height: 700, channels: 3, background: '#c08040' } }).jpeg({ quality: 95 }).toBuffer();
  catalog = createCatalog({ db, fetch: fakeUpstream, now: () => clock });
  prices = createPrices({
    db,
    tcgUpdatedAt: async () => tcgLatest,
    fetchTcgPrices: async (index) => {
      tcgDownloads.push(index.length);
      const file: PriceFile = { updatedAt: tcgLatest, p: { ed1: [101, 1.5, 9.99] }, s: {} };
      return { file, stats: { matched: 1, priced: 1, editions: 1 } };
    },
    now: () => clock,
  });
  server = createServer(
    createApp({
      db,
      sendCode: async (to, code, lang) => void (sent.set(to, code), sentLang.set(to, lang)),
      sendMail: async (mail) => void mails.push(mail),
      catalog,
      prices,
      review: { email: 'review@example.com', code: '424242' },
      testAccounts: true,
      now: () => clock,
    }),
  );
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const api = () => createApiBackend(base);
const card = (slug: string, uuid: string, extra: Record<string, unknown> = {}) => ({
  key: `${slug}:${uuid}${extra.special ? ':special' : extra.foil ? ':foil' : ''}`,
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
      { ...card('lavasoul-tiger', 'u1', { foil: true, special: true }), quantity: 1 },
    ],
    wishlist: [card('abnegation', 'u9', { foil: true })],
  };
  const first = await api().sync(token, 'merge', phoneA as never);
  assert.equal(first.inventory.length, 3);
  assert.deepEqual(first.inventory.filter((i) => i.foil).map((i) => i.key).sort(), ['lavasoul-tiger:u1:foil', 'lavasoul-tiger:u1:special']);
  assert.equal(first.inventory[0].addedAt, 1764633600123); // epoch ms survive exactly
  assert.equal(first.wishlist[0].foil, true);

  // Reinstalled phone: has 1 normal tiger + a new card, signs in → merge.
  const phoneB = { inventory: [{ ...card('lavasoul-tiger', 'u1'), quantity: 1 }, { ...card('arcane-sight', 'u2'), quantity: 3 }], wishlist: [] };
  const merged = await api().sync(token, 'merge', phoneB as never);
  const qty = Object.fromEntries(merged.inventory.map((i) => [i.key, i.quantity]));
  assert.deepEqual(qty, { 'lavasoul-tiger:u1': 2, 'lavasoul-tiger:u1:foil': 1, 'lavasoul-tiger:u1:special': 1, 'arcane-sight:u2': 3 });
  assert.equal(merged.wishlist.length, 1);
  assert.equal(merged.wishlist[0].quantity, 1);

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

// ---- test accounts -------------------------------------------------------------

test('test accounts sign in with the fixed code and start with sample cards', async () => {
  const before = sent.size;
  await api().requestCode('alice@test.cardsenal.com'); // no email is sent
  assert.equal(sent.size, before);
  await assert.rejects(api().verifyCode('alice@test.cardsenal.com', '123456'), /000000/);
  const s = await api().verifyCode('alice@test.cardsenal.com', '000000');
  assert.equal(s.user.displayName, 'Alice（測試）');
  const c = await api().getCollection(s.token);
  assert.equal(c.inventory.length, 5);
  assert.equal(c.wishlist.length, 2);
  assert.ok(c.inventory.some((i) => i.key === 'lavasoul-tiger:30j57myje7:foil' && i.foil && i.quantity === 1));

  // Signing in again keeps what was changed; samples are only added to a new account.
  await api().applyChange(s.token, { list: 'inventory', op: 'clear' });
  const again = await api().verifyCode('alice@test.cardsenal.com', '000000');
  assert.equal((await api().getCollection(again.token)).inventory.length, 0);

  // Deleting the account starts it over.
  await api().deleteAccount(again.token);
  const fresh = await api().verifyCode('alice@test.cardsenal.com', '000000');
  assert.equal((await api().getCollection(fresh.token)).inventory.length, 5);

  const carol = await api().verifyCode('carol@test.cardsenal.com', '000000');
  assert.deepEqual(await api().getCollection(carol.token), { inventory: [], wishlist: [] });
});

test('test accounts are off unless enabled', async () => {
  const db = pgliteDb(new PGlite());
  await applySchema(db);
  const mails: string[] = [];
  const s = createServer(createApp({ db, sendCode: async (to) => void mails.push(to) }));
  await new Promise<void>((r) => s.listen(0, r));
  const off = createApiBackend(`http://127.0.0.1:${(s.address() as AddressInfo).port}`);
  try {
    await off.requestCode('alice@test.cardsenal.com');
    assert.deepEqual(mails, ['alice@test.cardsenal.com']); // treated like any other email
    await assert.rejects(off.verifyCode('alice@test.cardsenal.com', '000000'), /不正確/);
  } finally {
    s.close();
    await db.close();
  }
});

// ---- per-item collection API ------------------------------------------------------

test('inventory: put adds or updates one card, delete removes it, clear empties the list', async () => {
  const { token } = await signIn('items@example.com');
  const tiger = { ...card('lavasoul-tiger', 'u1'), quantity: 1 };
  const foil = { ...card('lavasoul-tiger', 'u1', { foil: true }), quantity: 2 };
  await api().applyChange(token, { list: 'inventory', op: 'put', item: tiger as never });
  await api().applyChange(token, { list: 'inventory', op: 'put', item: foil as never });
  await api().applyChange(token, { list: 'inventory', op: 'put', item: { ...tiger, quantity: 3 } as never });
  let c = await api().getCollection(token);
  assert.deepEqual(
    Object.fromEntries(c.inventory.map((i) => [i.key, i.quantity])),
    { 'lavasoul-tiger:u1': 3, 'lavasoul-tiger:u1:foil': 2 },
  );

  // GET /inventory returns the same list on its own
  const res = await fetch(`${base}/inventory`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal((await res.json()).length, 2);

  await api().applyChange(token, { list: 'inventory', op: 'delete', key: 'lavasoul-tiger:u1:foil' });
  await api().applyChange(token, { list: 'inventory', op: 'delete', key: 'not-there:x' }); // no error
  c = await api().getCollection(token);
  assert.deepEqual(c.inventory.map((i) => i.key), ['lavasoul-tiger:u1']);

  await api().applyChange(token, { list: 'inventory', op: 'clear' });
  assert.equal((await api().getCollection(token)).inventory.length, 0);
});

test('wishlist: put, delete and clear', async () => {
  const { token } = await signIn('wish@example.com');
  const a = card('abnegation', 'u9', { foil: true });
  const b = card('arcane-sight', 'u2');
  await api().applyChange(token, { list: 'wishlist', op: 'put', item: a as never });
  await api().applyChange(token, { list: 'wishlist', op: 'put', item: b as never });
  await api().applyChange(token, { list: 'wishlist', op: 'put', item: { ...a, quantity: 3 } as never }); // same key again: still one row
  let c = await api().getCollection(token);
  assert.equal(c.wishlist.length, 2);
  assert.equal(c.wishlist.find((i) => i.key === 'abnegation:u9:foil')?.quantity, 3);
  assert.equal(c.wishlist.find((i) => i.key === 'arcane-sight:u2')?.quantity, 1); // sent without a quantity
  assert.equal(c.wishlist.find((i) => i.key === 'abnegation:u9:foil')?.foil, true);
  await api().applyChange(token, { list: 'wishlist', op: 'delete', key: 'abnegation:u9:foil' });
  c = await api().getCollection(token);
  assert.deepEqual(c.wishlist.map((i) => i.key), ['arcane-sight:u2']);
  await api().applyChange(token, { list: 'wishlist', op: 'clear' });
  assert.equal((await api().getCollection(token)).wishlist.length, 0);
});

test('item API: rejects bad data, a key that does not match, and other users', async () => {
  const { token } = await signIn('guard@example.com');
  const other = await signIn('other@example.com');
  const tiger = { ...card('lavasoul-tiger', 'u1'), quantity: 1 };
  await assert.rejects(api().applyChange(token, { list: 'inventory', op: 'put', item: { ...tiger, quantity: 0 } as never }), /數量/);
  const put = (path: string, body: unknown, t = token) =>
    fetch(`${base}${path}`, { method: 'PUT', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await put(`/inventory/${encodeURIComponent('arcane-sight:u2')}`, tiger)).status, 400); // path key ≠ card
  assert.equal((await put(`/inventory/${encodeURIComponent(tiger.key)}`, tiger, 'nope')).status, 401);
  assert.equal((await fetch(`${base}/inventory/x`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status, 405);

  // each user only sees and changes their own cards
  await api().applyChange(other.token, { list: 'inventory', op: 'put', item: tiger as never });
  await api().applyChange(token, { list: 'inventory', op: 'delete', key: tiger.key });
  await api().applyChange(token, { list: 'inventory', op: 'clear' });
  assert.equal((await api().getCollection(other.token)).inventory.length, 1);
  assert.equal((await api().getCollection(token)).inventory.length, 0);
});

test('CORS allows PUT for the item API', async () => {
  const pre = await fetch(`${base}/inventory/x`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://cardsenal.com', 'Access-Control-Request-Method': 'PUT' },
  });
  assert.match(pre.headers.get('access-control-allow-methods') ?? '', /PUT/);
});

// ---- Excel export ---------------------------------------------------------------------

/** The files in a zip written by xlsx.ts (deflate, sizes in the local headers). */
function unzip(buf: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  for (let at = 0; buf.readUInt32LE(at) === 0x04034b50; ) {
    const size = buf.readUInt32LE(at + 18);
    const nameLen = buf.readUInt16LE(at + 26);
    const name = buf.toString('utf8', at + 30, at + 30 + nameLen);
    const start = at + 30 + nameLen + buf.readUInt16LE(at + 28);
    files.set(name, inflateRawSync(buf.subarray(start, start + size)).toString('utf8'));
    at = start + size;
  }
  return files;
}

test('zip: round-trips through the reader above', () => {
  const files = unzip(zip([{ name: 'a.txt', data: Buffer.from('héllo') }, { name: 'b/c.xml', data: Buffer.from('<x/>') }]));
  assert.deepEqual([...files], [['a.txt', 'héllo'], ['b/c.xml', '<x/>']]);
});

test('export: emails an Excel file of the collection to the signed-in address', async () => {
  const { token } = await signIn('export@example.com');
  mails.length = 0;
  const data = {
    inventory: [
      { name: 'Lavasoul Tiger', edition: 'AMB 111', rarity: 'U', finish: '普卡', quantity: 3, price: 0.25 },
      { name: 'Tom & <Jerry>', edition: 'DOA 1', rarity: 'CSR', finish: '簽卡', quantity: 1, price: null },
    ],
    wishlist: [{ name: 'Arcane Sight', edition: 'DOA 9', rarity: 'C', finish: '閃卡', want: 4, owned: 1, price: 1.5 }],
    pricesUpdatedAt: '2026-12-01T00:00:00Z',
  };
  assert.deepEqual(await api().emailExport(token, data), { email: 'export@example.com' });
  assert.equal(mails.length, 1);
  const [mail] = mails;
  assert.equal(mail.to, 'export@example.com');
  assert.match(mail.subject, /Cardsenal 收藏清單 2026-12-02/);
  assert.match(mail.text, /庫存共 4 張，估計市值 \$0\.75/);
  assert.equal(mail.attachments?.[0].filename, 'cardsenal-2026-12-02.xlsx');

  const files = unzip(mail.attachments![0].content);
  assert.ok(files.has('[Content_Types].xml') && files.has('xl/workbook.xml') && files.has('xl/styles.xml'));
  assert.match(files.get('xl/workbook.xml')!, /<sheet name="庫存"[^>]*\/><sheet name="願望清單"/);
  const inv = files.get('xl/worksheets/sheet1.xml')!;
  assert.match(inv, /<t xml:space="preserve">卡名<\/t>/);
  assert.match(inv, /Tom &amp; &lt;Jerry&gt;/); // escaped
  assert.match(inv, /<c r="G2" s="2"><f>E2\*F2<\/f><v>0.75<\/v><\/c>/); // subtotal formula with its value
  assert.doesNotMatch(inv, /r="G3"/); // no price, no subtotal
  assert.match(inv, /<c r="E4" s="1"><f>SUM\(E2:E3\)<\/f><v>4<\/v><\/c>/); // bold total row
  assert.match(inv, /資料日期 2026-12-01/);
  const wish = files.get('xl/worksheets/sheet2.xml')!;
  assert.match(wish, /<c r="H2" s="2"><f>E2\*G2<\/f><v>6<\/v><\/c>/); // wanted × price

  await assert.rejects(api().emailExport(token, { inventory: [], wishlist: [] }), /沒有東西可以匯出/);
  await assert.rejects(api().emailExport(token, { inventory: [{ ...data.inventory[0], quantity: -1 }], wishlist: [] }), /quantity/);
  await assert.rejects(api().emailExport('nope', data), /登入/);
  assert.equal(mails.length, 1);
});

test('English: Accept-Language en gets English errors, code email and Excel file', async () => {
  clock += 16 * 60_000; // a new window for the per-IP sign-in limit
  const en = createApiBackend(base, 'en');
  await en.requestCode('english@example.com');
  assert.equal(sentLang.get('english@example.com'), 'en');
  await assert.rejects(en.requestCode('english@example.com'), /Please wait 60 seconds/);
  await assert.rejects(en.verifyCode('english@example.com', '12345'), /6 digits/);
  const code = sent.get('english@example.com')!;
  const { token } = await en.verifyCode('english@example.com', code);
  clock += 61_000;

  mails.length = 0;
  const data = {
    inventory: [{ name: 'Lavasoul Tiger', edition: 'AMB 111', rarity: 'U', finish: 'Normal', quantity: 2, price: 0.25 }],
    wishlist: [],
    pricesUpdatedAt: '2026-12-01T00:00:00Z',
  };
  await en.emailExport(token, data);
  const [mail] = mails;
  assert.match(mail.subject, /^Your Cardsenal collection /);
  assert.match(mail.text, /has 2 cards, worth about \$0\.50/);
  const files = unzip(mail.attachments![0].content);
  assert.match(files.get('xl/workbook.xml')!, /<sheet name="Collection"[^>]*\/><sheet name="Wishlist"/);
  const inv = files.get('xl/worksheets/sheet1.xml')!;
  assert.match(inv, /<t xml:space="preserve">Card<\/t>/);
  assert.match(inv, /as of 2026-12-01/);
  await assert.rejects(en.emailExport(token, { inventory: [], wishlist: [] }), /nothing to export/);

  // No header (app builds from before English): Chinese, as before.
  const res = await fetch(`${base}/no-such-route`);
  assert.equal((await res.json()).error, '找不到這個 API');
});

test('export: at most 10 an hour per account', async () => {
  clock += 16 * 60_000; // a new window for the per-IP sign-in limit, which the tests above used up
  const { token } = await signIn('busy@example.com');
  const data = { inventory: [{ name: 'A', edition: 'X 1', rarity: 'C', finish: '普卡', quantity: 1, price: 1 }], wishlist: [] };
  for (let i = 0; i < 10; i++) await api().emailExport(token, data);
  await assert.rejects(api().emailExport(token, data), /太頻繁/);
});

test('docs: /docs page and /openapi.json, and every documented route exists', async () => {
  const page = await fetch(`${base}/docs`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') ?? '', /text\/html/);
  assert.match(await page.text(), /swagger-ui-bundle\.js" integrity="sha384-/);
  const spec = await (await fetch(`${base}/openapi.json`)).json();
  assert.equal(spec.openapi, '3.1.0');

  // Without a token an existing route answers 200, 204, 400 or 401 — never 404 or 405
  // (503: GET /prices before the first price sync).
  for (const [path, ops] of Object.entries(openApiSpec.paths)) {
    for (const method of Object.keys(ops).filter((m) => m !== 'parameters')) {
      const url = base + path.replace('{key}', encodeURIComponent('a:b')).replace('{slug}', 'lavasoul-tiger').replace('{uuid}', '30j57myje7');
      const res = await fetch(url, { method: method.toUpperCase(), headers: { 'Content-Type': 'application/json' }, body: method === 'get' || method === 'delete' ? undefined : '{}' });
      assert.ok([200, 204, 400, 401, 503].includes(res.status), `${method.toUpperCase()} ${path} → ${res.status}`);
    }
  }
});

test('pages: /guide, /privacy and /support in Chinese or English', async () => {
  for (const path of ['/guide', '/privacy', '/support']) {
    const zh = await fetch(`${base}${path}`);
    assert.equal(zh.status, 200);
    assert.match(zh.headers.get('content-type') ?? '', /text\/html/);
    const zhText = await zh.text();
    assert.match(zhText, /<html lang="zh-Hant">/);
    assert.match(zhText, /yueh80119@gmail\.com/);
    const en = await (await fetch(`${base}${path}`, { headers: { 'Accept-Language': 'en-US,en;q=0.9' } })).text();
    assert.match(en, /<html lang="en">/);
    assert.match(await (await fetch(`${base}${path}?lang=en`)).text(), /<html lang="en">/);
    assert.match(await (await fetch(`${base}${path}/?lang=zh`, { headers: { 'Accept-Language': 'en' } })).text(), /<html lang="zh-Hant">/);
  }
  assert.match(await (await fetch(`${base}/privacy?lang=en`)).text(), /Delete account/);
});

test('product page at / with its images; /health stays JSON', async () => {
  const zh = await fetch(`${base}/`);
  assert.equal(zh.status, 200);
  assert.match(zh.headers.get('content-type') ?? '', /text\/html/);
  const zhText = await zh.text();
  assert.match(zhText, /<html lang="zh-Hant">/);
  assert.match(zhText, /<a class="badge" href="https:\/\/apps\.apple\.com\/app\/id6843043744"><img src="\/site\/app-store-badge\.zh\.svg"/);
  assert.match(zhText, /href="https:\/\/expo\.dev\/artifacts\/eas\/[^"]+\.apk">.*下載 APK.*Android/);
  assert.match(zhText, /<dialog class="apk"[\s\S]*仍要安裝[\s\S]*<a href="https:\/\/expo\.dev\/artifacts\/eas\/[^"]+\.apk" id="apk-download">/);
  assert.match(zhText, /<meta property="og:image" content="https:\/\/cardsenal\.com\/site\/og\.zh\.png">/);
  // X reads its own tags first
  assert.match(zhText, /<meta name="twitter:image" content="https:\/\/cardsenal\.com\/site\/og\.zh\.png">/);
  assert.match(zhText, /<meta name="twitter:title" content="Cardsenal/);
  const en = await (await fetch(`${base}/`, { headers: { 'Accept-Language': 'en' } })).text();
  assert.match(en, /<html lang="en">/);
  // support and privacy are linked only in the footer
  assert.doesNotMatch(zhText.slice(0, zhText.indexOf('<footer>')), /href="\/(support|privacy)/);
  assert.match(zhText.slice(zhText.indexOf('<footer>')), /href="\/support\?lang=zh"[\s\S]*href="\/privacy\?lang=zh"/);
  // every image the pages link to is served
  const pages = [zhText, en];
  for (const lang of ['zh', 'en']) pages.push(await (await fetch(`${base}/guide?lang=${lang}`)).text());
  const linked = (html: string) => [...html.matchAll(/(?:src="|og:image" content="https:\/\/cardsenal\.com)(\/site\/[^"]+)"/g)].map((m) => m[1]);
  for (const src of new Set(pages.flatMap(linked))) {
    const img = await fetch(`${base}${src}`);
    assert.equal(img.status, 200, src);
    assert.match(img.headers.get('content-type') ?? '', /^image\//);
    await img.arrayBuffer();
  }
  for (const bad of ['/site/missing.webp', '/site/..%2Fpackage.json', '/site/pages.ts']) {
    const res = await fetch(`${base}${bad}`);
    assert.equal(res.status, 404, bad);
    await res.arrayBuffer();
  }
  // link-preview crawlers check pages with HEAD
  for (const path of ['/', '/guide', '/site/og.zh.png']) {
    const head = await fetch(`${base}${path}`, { method: 'HEAD' });
    assert.equal(head.status, 200, path);
    assert.equal((await head.arrayBuffer()).byteLength, 0, path);
  }
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
});

test('cards: fetched once on demand, then served from the database', async () => {
  upstreamCalls.length = 0;
  const first = await fetch(`${base}/cards/academy-attendant`);
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { slug: 'academy-attendant', name: 'academy-attendant', version: 1 });
  assert.match(first.headers.get('cache-control') ?? '', /max-age/);
  await fetch(`${base}/cards/academy-attendant`);
  assert.deepEqual(upstreamCalls, ['/cards/academy-attendant']);
  assert.equal((await fetch(`${base}/cards/no-such-card`)).status, 404);
  assert.equal((await fetch(`${base}/cards/..%2Fadmin`)).status, 404);
});

test('cards: a stale card is served at once and refreshed in the background', async () => {
  await fetch(`${base}/cards/lavasoul-tiger`);
  upstreamCards[0].version = 2;
  clock += 2 * 24 * 60 * 60_000;
  upstreamCalls.length = 0;
  const stale = await (await fetch(`${base}/cards/lavasoul-tiger`)).json();
  assert.equal(stale.version, 1);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(upstreamCalls, ['/cards/lavasoul-tiger']);
  assert.equal((await (await fetch(`${base}/cards/lavasoul-tiger`)).json()).version, 2);
});

test('cards: the daily sync copies every page, and skips when fresh', async () => {
  clock += 2 * 24 * 60 * 60_000;
  assert.equal(await catalog.syncIfStale(), 3);
  assert.equal(await catalog.syncIfStale(), 0);
  upstreamCalls.length = 0;
  assert.equal((await fetch(`${base}/cards/abiding-figures`)).status, 200);
  assert.deepEqual(upstreamCalls, []);
});

test('images: resized to WebP, cached in memory', async () => {
  upstreamCalls.length = 0;
  const thumb = await fetch(`${base}/images/30j57myje7.webp?w=160`);
  assert.equal(thumb.status, 200);
  assert.equal(thumb.headers.get('content-type'), 'image/webp');
  assert.match(thumb.headers.get('cache-control') ?? '', /max-age=2592000/);
  const meta = await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 160, 224]);
  await fetch(`${base}/images/30j57myje7.webp?w=160`);
  assert.deepEqual(upstreamCalls, ['/cards/images/30j57myje7.jpg']); // the second request came from memory
  const full = await sharp(Buffer.from(await (await fetch(`${base}/images/30j57myje7.webp`)).arrayBuffer())).metadata();
  assert.equal(full.width, 500);
  assert.equal((await fetch(`${base}/images/30j57myje7.webp?w=4000`)).status, 400);
  assert.equal((await fetch(`${base}/images/missing123.webp?w=160`)).status, 404);
  assert.equal((await fetch(`${base}/images/a.b.webp`)).status, 404);
});

test('prices: refreshed when tcgcsv has new data, served gzipped with an ETag', async () => {
  await catalog.syncAll(); // prices are matched against the card cache
  // (an earlier GET /prices may already have synced in the background: start from new tcgcsv data)
  tcgLatest = '2026-12-01T21:00:00.000Z';
  const downloads = tcgDownloads.length;
  assert.equal(await prices.refresh(), true);
  assert.equal(tcgDownloads.length, downloads + 1);
  assert.equal(tcgDownloads.at(-1), 3);
  const res = await fetch(`${base}/prices`); // fetch asks for gzip and unzips it
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-encoding'), 'gzip');
  const etag = res.headers.get('etag')!;
  assert.deepEqual(await res.json(), { updatedAt: tcgLatest, p: { ed1: [101, 1.5, 9.99] }, s: {} });
  const again = await fetch(`${base}/prices`, { headers: { 'If-None-Match': etag } });
  assert.equal(again.status, 304);
  await again.arrayBuffer();

  // nothing new at tcgcsv: only the timestamp is asked for
  assert.equal(await prices.refresh(), false);
  assert.equal(tcgDownloads.length, downloads + 1);
  // tcgcsv refreshed: a new download and a new ETag
  tcgLatest = '2026-12-02T20:00:00.000Z';
  assert.equal(await prices.refresh(), true);
  assert.equal(tcgDownloads.length, downloads + 2);
  const fresh = await fetch(`${base}/prices`, { headers: { 'If-None-Match': etag } });
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).updatedAt, tcgLatest);
});
