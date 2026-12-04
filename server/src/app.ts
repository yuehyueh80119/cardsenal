// The member API: the endpoints in docs/member-api.md, on plain node:http.

import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Catalog } from './catalog.ts';
import type { Db, Queryable } from './db.ts';
import { buildExport, parseExport, taipeiDate } from './export.ts';
import type { Mailer, SendMail } from './mailer.ts';
import { mergeInventory, mergeWishlist, type InventoryItem, type WishlistItem } from './merge.ts';
import { findTestAccount, sampleItems, TEST_CODE } from './test-accounts.ts';
import { docsHtml, openApiSpec } from './openapi.ts';
import {
  HttpError,
  parseCode,
  parseDisplayName,
  parseEmail,
  parseInventoryItem,
  parseSync,
  parseWishlistItem,
} from './validate.ts';

export type AppOptions = {
  db: Db;
  sendCode: Mailer;
  /** Other mail (the collection export); omitted = exports are refused. */
  sendMail?: SendMail;
  /** card data and resized images (catalog.ts) */
  catalog: Catalog;
  /** App Store review account: this email signs in with this fixed code, no email sent. */
  review?: { email: string; code: string };
  /** Fixed test members (test-accounts.ts) sign in with a fixed code, no email sent.
   *  Never turn this on in production. */
  testAccounts?: boolean;
  /** Web origins allowed to call the API from a browser (CORS); '*' or omitted = any origin.
   *  Auth is a bearer token, never a cookie, so allowing any origin does not enable CSRF. */
  corsOrigins?: string[];
  /** Header that holds the real client IP when a trusted proxy sets it (e.g. 'cf-connecting-ip').
   *  Omitted: the last X-Forwarded-For entry, which is the one Cloud Run's own proxy appends. */
  clientIpHeader?: string;
  /** for tests */
  now?: () => number;
};

const CODE_TTL_MIN = 10;
const CODE_RESEND_SEC = 60;
const CODE_MAX_ATTEMPTS = 5;
const SESSION_TTL_DAYS = 180;
const MAX_BODY = 8 * 1024 * 1024; // a 20,000-card collection is ~5 MB of JSON

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const codeHash = (email: string, code: string) => sha256(`${email}:${code}`);

type UserRow = { id: string; email: string; display_name: string; created_at: Date };
const toUser = (r: UserRow) => ({
  id: r.id,
  email: r.email,
  displayName: r.display_name,
  createdAt: new Date(r.created_at).toISOString(),
});

/** Per-IP request budget for the sign-in endpoints (in memory; fine for one instance). */
function rateLimiter(limit: number, windowMs: number, now: () => number, message = '嘗試次數太多，請稍後再試') {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string) => {
    const t = now();
    const h = hits.get(key);
    if (!h || h.resetAt <= t) {
      if (hits.size > 10_000) hits.clear();
      hits.set(key, { count: 1, resetAt: t + windowMs });
      return;
    }
    if (++h.count > limit) throw new HttpError(429, message);
  };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, '資料太大');
    chunks.push(chunk as Buffer);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, '請求格式不正確');
  }
}

/** The client IP for rate limiting. The first X-Forwarded-For entry is whatever the client sent,
 *  so it can be forged; the last one is appended by the platform's own proxy. */
export function clientIp(req: IncomingMessage, header?: string): string {
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(',') : (v ?? '')).split(',').map((s) => s.trim()).filter(Boolean);
  if (header) {
    const v = pick(req.headers[header.toLowerCase()]);
    if (v.length) return v[0];
  }
  return pick(req.headers['x-forwarded-for']).at(-1) ?? req.socket.remoteAddress ?? '';
}

function sendHtml(res: ServerResponse, html: string) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) });
  res.end(html);
}

function send(res: ServerResponse, status: number, body?: unknown) {
  if (body === undefined) {
    res.writeHead(status).end();
    return;
  }
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(json) });
  res.end(json);
}

export function createApp({
  db,
  sendCode,
  sendMail,
  catalog,
  review,
  testAccounts = false,
  corsOrigins,
  clientIpHeader,
  now = Date.now,
}: AppOptions) {
  const anyOrigin = !corsOrigins?.length || corsOrigins.includes('*');

  function cors(req: IncomingMessage, res: ServerResponse) {
    const origin = req.headers.origin;
    if (!origin) return;
    if (anyOrigin) res.setHeader('Access-Control-Allow-Origin', '*');
    else if (corsOrigins!.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else return;
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  const limitCode = rateLimiter(10, 15 * 60_000, now);
  const limitVerify = rateLimiter(30, 15 * 60_000, now);
  const limitExport = rateLimiter(10, 60 * 60_000, now, '寄送太頻繁，請過一陣子再試');

  async function authUser(req: IncomingMessage): Promise<UserRow> {
    const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    if (!m) throw new HttpError(401, '尚未登入');
    const { rows } = await db.query<UserRow>(
      `select u.* from sessions s join users u on u.id = s.user_id
       where s.token_hash = $1 and s.expires_at > to_timestamp($2 / 1000.0)`,
      [sha256(m[1]), now()],
    );
    if (!rows[0]) throw new HttpError(401, '登入已失效，請重新登入');
    return rows[0];
  }

  // ---- auth ------------------------------------------------------------------

  const testAccount = (email: string) => (testAccounts ? findTestAccount(email) : undefined);

  async function requestCode(email: string) {
    if (review && email === review.email) return;
    if (testAccount(email)) return;
    const { rows } = await db.query<{ created_at: Date }>('select created_at from login_codes where email = $1', [email]);
    if (rows[0] && now() - new Date(rows[0].created_at).getTime() < CODE_RESEND_SEC * 1000)
      throw new HttpError(429, `請等 ${CODE_RESEND_SEC} 秒後再重寄驗證碼`);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await db.query(
      `insert into login_codes (email, code_hash, created_at, expires_at, attempts)
       values ($1, $2, to_timestamp($3 / 1000.0), to_timestamp($3 / 1000.0) + make_interval(mins => $4), 0)
       on conflict (email) do update set code_hash = excluded.code_hash, created_at = excluded.created_at,
         expires_at = excluded.expires_at, attempts = 0`,
      [email, codeHash(email, code), now(), CODE_TTL_MIN],
    );
    try {
      await sendCode(email, code);
    } catch {
      await db.query('delete from login_codes where email = $1', [email]);
      throw new HttpError(502, '驗證碼寄送失敗，請稍後再試');
    }
  }

  async function checkCode(email: string, code: string) {
    if (review && email === review.email) {
      if (code !== review.code) throw new HttpError(400, '驗證碼不正確');
      return;
    }
    if (testAccount(email)) {
      if (code !== TEST_CODE) throw new HttpError(400, `驗證碼不正確（測試帳號請輸入 ${TEST_CODE}）`);
      return;
    }
    const { rows } = await db.query<{ code_hash: string; attempts: number; expires: boolean }>(
      `select code_hash, attempts, expires_at <= to_timestamp($2 / 1000.0) as expires from login_codes where email = $1`,
      [email, now()],
    );
    const row = rows[0];
    if (!row || row.expires) throw new HttpError(400, '驗證碼已過期，請重新寄送');
    if (row.attempts >= CODE_MAX_ATTEMPTS) throw new HttpError(400, '錯誤次數太多，請重新寄送驗證碼');
    const ok = timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(codeHash(email, code)));
    if (!ok) {
      await db.query('update login_codes set attempts = attempts + 1 where email = $1', [email]);
      throw new HttpError(400, '驗證碼不正確');
    }
    await db.query('delete from login_codes where email = $1', [email]);
  }

  async function verify(email: string, code: string) {
    await checkCode(email, code);
    const test = testAccount(email);
    // `created` is true only for a brand-new account (xmax is 0 for a freshly inserted row).
    const { rows } = await db.query<UserRow & { created: boolean }>(
      `insert into users (email, display_name) values ($1, $2)
       on conflict (email) do update set email = excluded.email
       returning *, (xmax = 0) as created`,
      [email, test?.displayName ?? email.split('@')[0].slice(0, 30)],
    );
    const user = rows[0];
    if (test && user.created) {
      const { inventory, wishlist } = sampleItems(test, now());
      for (const item of inventory) await putInventory(db, user.id, item);
      for (const item of wishlist) await putWishlist(db, user.id, item);
    }
    const token = randomBytes(32).toString('base64url');
    await db.query(
      `insert into sessions (token_hash, user_id, expires_at)
       values ($1, $2, to_timestamp($3 / 1000.0) + make_interval(days => $4))`,
      [sha256(token), user.id, now(), SESSION_TTL_DAYS],
    );
    return { token, user: toUser(user) };
  }

  // ---- collection --------------------------------------------------------------

  async function loadCollection(tx: Queryable, userId: string) {
    const cols = `key, slug, name, edition_uuid as "editionUuid", edition_label as "editionLabel", rarity, image, foil,
                  added_at::float8 as "addedAt"`;
    const inv = await tx.query<InventoryItem>(
      `select ${cols}, quantity from inventory_items where user_id = $1 order by added_at desc`,
      [userId],
    );
    const wish = await tx.query<WishlistItem>(
      `select ${cols}, quantity from wishlist_items where user_id = $1 order by added_at desc`,
      [userId],
    );
    return { inventory: inv.rows, wishlist: wish.rows };
  }

  const ITEM_COLS = `key, slug, name, edition_uuid as "editionUuid", edition_label as "editionLabel", rarity, image, foil,
                     added_at::float8 as "addedAt"`;

  async function putInventory(tx: Queryable, userId: string, item: InventoryItem) {
    const { rows } = await tx.query<InventoryItem>(
      `insert into inventory_items (user_id, key, slug, name, edition_uuid, edition_label, rarity, image, foil, quantity, added_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (user_id, key) do update set slug = excluded.slug, name = excluded.name,
         edition_uuid = excluded.edition_uuid, edition_label = excluded.edition_label, rarity = excluded.rarity,
         image = excluded.image, foil = excluded.foil, quantity = excluded.quantity, added_at = excluded.added_at
       returning ${ITEM_COLS}, quantity`,
      [userId, item.key, item.slug, item.name, item.editionUuid, item.editionLabel, item.rarity, item.image, item.foil ?? false, item.quantity, item.addedAt],
    );
    return rows[0];
  }

  async function putWishlist(tx: Queryable, userId: string, item: WishlistItem) {
    const { rows } = await tx.query<WishlistItem>(
      `insert into wishlist_items (user_id, key, slug, name, edition_uuid, edition_label, rarity, image, foil, quantity, added_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (user_id, key) do update set slug = excluded.slug, name = excluded.name,
         edition_uuid = excluded.edition_uuid, edition_label = excluded.edition_label, rarity = excluded.rarity,
         image = excluded.image, foil = excluded.foil, quantity = excluded.quantity, added_at = excluded.added_at
       returning ${ITEM_COLS}, quantity`,
      [userId, item.key, item.slug, item.name, item.editionUuid, item.editionLabel, item.rarity, item.image, item.foil ?? false, item.quantity, item.addedAt],
    );
    return rows[0];
  }

  async function sync(userId: string, body: unknown) {
    const input = parseSync(body);
    return db.transaction(async (tx) => {
      // One sync per user at a time.
      await tx.query('select id from users where id = $1 for update', [userId]);
      let inventory: InventoryItem[];
      let wishlist: WishlistItem[];
      if (input.mode === 'merge') {
        const cloud = await loadCollection(tx, userId);
        inventory = mergeInventory(cloud.inventory, input.inventory);
        wishlist = mergeWishlist(cloud.wishlist, input.wishlist);
      } else {
        // push: the device's copy replaces the cloud copy (duplicate keys: last one wins).
        inventory = [...new Map(input.inventory.map((i) => [i.key, i])).values()];
        wishlist = [...new Map(input.wishlist.map((i) => [i.key, i])).values()];
      }

      const recordset = `x(key text, slug text, name text, "editionUuid" text, "editionLabel" text, rarity text,
                           image text, foil boolean, quantity int, "addedAt" bigint)`;
      await tx.query('delete from inventory_items where user_id = $1', [userId]);
      await tx.query(
        `insert into inventory_items (user_id, key, slug, name, edition_uuid, edition_label, rarity, image, foil, quantity, added_at)
         select $1, x.key, x.slug, x.name, x."editionUuid", x."editionLabel", x.rarity, x.image, x.foil, x.quantity, x."addedAt"
         from jsonb_to_recordset($2::jsonb) as ${recordset}`,
        [userId, JSON.stringify(inventory)],
      );
      await tx.query('delete from wishlist_items where user_id = $1', [userId]);
      await tx.query(
        `insert into wishlist_items (user_id, key, slug, name, edition_uuid, edition_label, rarity, image, foil, quantity, added_at)
         select $1, x.key, x.slug, x.name, x."editionUuid", x."editionLabel", x.rarity, x.image, x.foil, x.quantity, x."addedAt"
         from jsonb_to_recordset($2::jsonb) as ${recordset}`,
        [userId, JSON.stringify(wishlist)],
      );
      const syncedAt = new Date(now()).toISOString();
      await tx.query(
        `insert into sync_state (user_id, synced_at) values ($1, $2)
         on conflict (user_id) do update set synced_at = excluded.synced_at`,
        [userId, syncedAt],
      );
      return { ...(await loadCollection(tx, userId)), syncedAt };
    });
  }

  // ---- routing -------------------------------------------------------------------

  async function route(req: IncomingMessage, res: ServerResponse) {
    const path = new URL(req.url ?? '/', 'http://x').pathname.replace(/\/+$/, '') || '/';
    const ip = clientIp(req, clientIpHeader);
    const route = `${req.method} ${path}`;
    if (req.method === 'OPTIONS') return send(res, 204); // CORS preflight

    // /inventory/<key> and /wishlist/<key>; keys contain ':' so the app URL-encodes them.
    // Public card data and images: cacheable, no sign-in.
    const cardMatch = /^\/cards\/([^/]+)$/.exec(path);
    if (cardMatch && req.method === 'GET') {
      const card = await catalog.getCard(cardMatch[1]);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return send(res, 200, card);
    }
    const imageMatch = /^\/images\/([^/]+)\.webp$/.exec(path);
    if (imageMatch && req.method === 'GET') {
      const width = Number(new URL(req.url ?? '/', 'http://x').searchParams.get('w') ?? 500);
      const webp = await catalog.getImage(imageMatch[1], width);
      res.writeHead(200, {
        'Content-Type': 'image/webp',
        'Content-Length': webp.length,
        'Cache-Control': 'public, max-age=2592000',
      });
      return res.end(webp);
    }

    const itemMatch = /^\/(inventory|wishlist)\/([^/]+)$/.exec(path);
    if (itemMatch) {
      const user = await authUser(req);
      const list = itemMatch[1] as 'inventory' | 'wishlist';
      let key: string;
      try {
        key = decodeURIComponent(itemMatch[2]);
      } catch {
        throw new HttpError(400, '網址格式不正確');
      }
      const table = list === 'inventory' ? 'inventory_items' : 'wishlist_items';
      if (req.method === 'PUT') {
        const body = await readJson(req);
        const item =
          list === 'inventory'
            ? await putInventory(db, user.id, parseInventoryItem(body, key))
            : await putWishlist(db, user.id, parseWishlistItem(body, key));
        return send(res, 200, item);
      }
      if (req.method === 'DELETE') {
        await db.query(`delete from ${table} where user_id = $1 and key = $2`, [user.id, key]);
        return send(res, 204);
      }
      throw new HttpError(405, '不支援這個方法');
    }

    switch (route) {
      case 'GET /':
      case 'GET /health': {
        await db.query('select 1');
        return send(res, 200, { ok: true });
      }
      case 'GET /openapi.json':
        return send(res, 200, openApiSpec);
      case 'GET /docs':
        return sendHtml(res, docsHtml);
      case 'POST /auth/code': {
        limitCode(ip);
        const body = (await readJson(req)) as Record<string, unknown>;
        await requestCode(parseEmail(body.email));
        return send(res, 204);
      }
      case 'POST /auth/verify': {
        limitVerify(ip);
        const body = (await readJson(req)) as Record<string, unknown>;
        return send(res, 200, await verify(parseEmail(body.email), parseCode(body.code)));
      }
      case 'PATCH /me': {
        const user = await authUser(req);
        const body = (await readJson(req)) as Record<string, unknown>;
        const { rows } = await db.query<UserRow>('update users set display_name = $2 where id = $1 returning *', [
          user.id,
          parseDisplayName(body.displayName),
        ]);
        return send(res, 200, toUser(rows[0]));
      }
      case 'POST /sync': {
        const user = await authUser(req);
        return send(res, 200, await sync(user.id, await readJson(req)));
      }
      case 'GET /collection': {
        const user = await authUser(req);
        return send(res, 200, await loadCollection(db, user.id));
      }
      case 'GET /inventory':
      case 'GET /wishlist': {
        const user = await authUser(req);
        const collection = await loadCollection(db, user.id);
        return send(res, 200, path === '/inventory' ? collection.inventory : collection.wishlist);
      }
      case 'DELETE /inventory':
      case 'DELETE /wishlist': {
        const user = await authUser(req);
        const table = path === '/inventory' ? 'inventory_items' : 'wishlist_items';
        await db.query(`delete from ${table} where user_id = $1`, [user.id]);
        return send(res, 204);
      }
      case 'POST /export/email': {
        const user = await authUser(req);
        if (!sendMail) throw new HttpError(503, '伺服器目前無法寄信');
        limitExport(user.id);
        const { xlsx, copies, value } = buildExport(parseExport(await readJson(req)));
        const date = taipeiDate(now());
        const usd = value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        try {
          await sendMail({
            to: user.email,
            subject: `Cardsenal 收藏清單 ${date}`,
            text:
              `附件是你在 ${date} 匯出的 Cardsenal 庫存與願望清單（Excel 檔）。\n\n` +
              `庫存共 ${copies.toLocaleString()} 張，估計市值 $${usd}（TCGplayer 市價）。`,
            attachments: [{ filename: `cardsenal-${date}.xlsx`, content: xlsx }],
          });
        } catch {
          throw new HttpError(502, '寄送失敗，請稍後再試');
        }
        return send(res, 200, { email: user.email });
      }
      case 'DELETE /me': {
        const user = await authUser(req);
        await db.query('delete from users where id = $1', [user.id]); // cascades to everything else
        return send(res, 204);
      }
      default:
        throw new HttpError(404, '找不到這個 API');
    }
  }

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    try {
      cors(req, res);
      await route(req, res);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      send(res, 500, { error: '伺服器發生錯誤，請稍後再試' });
    }
  };
}
