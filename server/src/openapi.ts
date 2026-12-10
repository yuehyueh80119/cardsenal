// OpenAPI 3.1 description of the member API, served at /openapi.json and shown at /docs
// (Swagger UI). Keep it in step with app.ts and docs/member-api.md; test/api.test.ts checks
// that every route here exists.

const json = (schema: object) => ({ content: { 'application/json': { schema } } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const ok = (description: string, schema: object) => ({ description, ...json(schema) });
const err = (description: string) => ({ description, ...json(ref('Error')) });
const noContent = { description: '成功，沒有內容' };

const authed = { security: [{ bearerAuth: [] }] };
const unauthorized = { 401: err('沒有登入，或 token 無效、過期') };
const badRequest = { 400: err('資料格式不正確（訊息會說明哪裡錯）') };

const keyParam = {
  name: 'key',
  in: 'path',
  required: true,
  description: '卡片的 key：`slug:editionUuid`，閃卡再加 `:foil`，特殊閃（Curio、Quicksilver）加 `:special`。網址裡要編碼（`:` → `%3A`），這個頁面會自動處理。',
  schema: { type: 'string' },
  example: 'lavasoul-tiger:30j57myje7',
};

const sampleCard = {
  slug: 'lavasoul-tiger',
  name: 'Lavasoul Tiger',
  editionUuid: '30j57myje7',
  editionLabel: 'AMB 111',
  rarity: 'U',
  image: '/cards/images/30j57myje7.jpg',
  foil: false,
  addedAt: 1764720000000,
};

function itemPaths(list: 'inventory' | 'wishlist') {
  const label = list === 'inventory' ? '庫存' : '願望清單';
  const schema = ref(list === 'inventory' ? 'InventoryItem' : 'WishlistItem');
  const tags = [label];
  return {
    [`/${list}`]: {
      get: { tags, summary: `取得${label}`, ...authed, responses: { 200: ok(`${label}，新加入的在前`, { type: 'array', items: schema }), ...unauthorized } },
      delete: { tags, summary: `清空${label}`, ...authed, responses: { 204: noContent, ...unauthorized } },
    },
    [`/${list}/{key}`]: {
      parameters: [keyParam],
      put: {
        tags,
        summary: `新增或更新一張卡（${label}）`,
        description:
          '整筆取代：送出卡片目前的完整狀態（例如數量 3 就送 `quantity: 3`），重送同一個請求不會出錯。body 可以省略 `key`；有帶的話必須和網址一致。',
        ...authed,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema,
              example: list === 'inventory' ? { ...sampleCard, quantity: 2 } : sampleCard,
            },
          },
        },
        responses: { 200: ok('存好的卡片', schema), ...badRequest, ...unauthorized },
      },
      delete: {
        tags,
        summary: `移除一張卡（${label}）`,
        description: '卡片不存在也回 204。',
        ...authed,
        responses: { 204: noContent, ...unauthorized },
      },
    },
  };
}

const card = {
  key: { type: 'string', description: '`slug:editionUuid`，閃卡再加 `:foil`，特殊閃加 `:special`（foil 為 true）；同一使用者內唯一', example: 'lavasoul-tiger:30j57myje7' },
  slug: { type: 'string', description: '官方 API 的卡片 slug', example: 'lavasoul-tiger' },
  name: { type: 'string', example: 'Lavasoul Tiger' },
  editionUuid: { type: 'string', description: '官方 API 的 edition uuid', example: '30j57myje7' },
  editionLabel: { type: 'string', example: 'AMB 111' },
  rarity: { type: 'string', example: 'U' },
  image: { type: 'string', example: '/cards/images/30j57myje7.jpg' },
  foil: { type: 'boolean', description: '閃卡；沒有這個欄位 = 普卡', default: false },
  addedAt: { type: 'number', description: '加入時間（epoch 毫秒）', example: 1764720000000 },
};
const cardRequired = ['slug', 'name', 'editionUuid', 'editionLabel', 'rarity', 'image', 'addedAt'];

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Cardsenal 會員 API',
    version: '1.0.0',
    description: [
      '會員登入，以及庫存、願望清單的雲端同步。卡片本身的資料（效果、圖片）由 App 向 Grand Archive 官方 API 取得，這裡只存使用者自己的紀錄。',
      '',
      '**怎麼試：**',
      '1. `POST /auth/code` 寄驗證碼，再用 `POST /auth/verify` 登入，複製回應裡的 `token`。',
      '2. 按右邊的 **Authorize**，貼上 token。之後的請求都會帶 `Authorization: Bearer <token>`。',
      '',
      '**測試帳號（只在 staging 和本機）：** `alice@test.cardsenal.com`、`bob@test.cardsenal.com`、`carol@test.cardsenal.com`，驗證碼都是 `000000`，不會寄信，可以直接跳到 `POST /auth/verify`。',
      '',
      '錯誤一律回 `{ "error": "給使用者看的中文訊息" }`。',
    ].join('\n'),
  },
  servers: [{ url: '/', description: '這台伺服器' }],
  tags: [
    { name: '登入', description: 'Email 驗證碼登入；第一次登入會自動建立帳號' },
    { name: '會員' },
    { name: '庫存' },
    { name: '願望清單' },
    { name: '同步', description: '一次讀寫整份收藏' },
    { name: '卡片', description: '官方 Grand Archive 卡片資料與卡圖的快取，不用登入' },
    { name: '系統' },
  ],
  paths: {
    '/auth/code': {
      post: {
        tags: ['登入'],
        summary: '寄出驗證碼',
        description: '6 位數，10 分鐘內有效；同一個 Email 60 秒內只能寄一次。測試帳號不會寄信。',
        requestBody: { required: true, ...json({ type: 'object', required: ['email'], properties: { email: { type: 'string', format: 'email', example: 'alice@test.cardsenal.com' } } }) },
        responses: { 204: { description: '已寄出' }, ...badRequest, 429: err('寄太頻繁'), 502: err('寄信失敗') },
      },
    },
    '/auth/verify': {
      post: {
        tags: ['登入'],
        summary: '用驗證碼登入',
        description: '錯 5 次後要重寄驗證碼。token 有效 180 天。',
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['email', 'code'],
            properties: { email: { type: 'string', format: 'email', example: 'alice@test.cardsenal.com' }, code: { type: 'string', pattern: '^\\d{6}$', example: '000000' } },
          }),
        },
        responses: {
          200: ok('登入成功', { type: 'object', required: ['token', 'user'], properties: { token: { type: 'string' }, user: ref('User') } }),
          400: err('驗證碼不正確或過期'),
          429: err('嘗試太頻繁'),
        },
      },
    },
    '/me': {
      patch: {
        tags: ['會員'],
        summary: '修改暱稱',
        ...authed,
        requestBody: { required: true, ...json({ type: 'object', required: ['displayName'], properties: { displayName: { type: 'string', maxLength: 30, example: 'Alice' } } }) },
        responses: { 200: ok('更新後的會員資料', ref('User')), ...badRequest, ...unauthorized },
      },
      delete: {
        tags: ['會員'],
        summary: '刪除帳號',
        description: '刪除帳號和所有雲端資料，無法復原。測試帳號刪除後再登入，會重新放入範例卡片。',
        ...authed,
        responses: { 204: noContent, ...unauthorized },
      },
    },
    '/collection': {
      get: {
        tags: ['同步'],
        summary: '取得庫存和願望清單',
        ...authed,
        responses: { 200: ok('目前的收藏', ref('Collection')), ...unauthorized },
      },
    },
    '/sync': {
      post: {
        tags: ['同步'],
        summary: '整份同步',
        description:
          '`merge`：這支裝置第一次同步時用。庫存同一張卡取較大的數量，願望清單取聯集，已在庫存的卡從願望清單移除。\n\n`push`：裝置資料直接取代雲端資料（舊版 App 用；新版改用逐張卡片的 API）。',
        ...authed,
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['mode', 'inventory', 'wishlist'],
            properties: {
              mode: { type: 'string', enum: ['merge', 'push'] },
              inventory: { type: 'array', maxItems: 20000, items: ref('InventoryItem') },
              wishlist: { type: 'array', maxItems: 20000, items: ref('WishlistItem') },
            },
          }),
        },
        responses: {
          200: ok('同步後的完整雲端資料', { allOf: [ref('Collection'), { type: 'object', properties: { syncedAt: { type: 'string', format: 'date-time' } } }] }),
          ...badRequest,
          ...unauthorized,
        },
      },
    },
    ...itemPaths('inventory'),
    ...itemPaths('wishlist'),
    '/export/email': {
      post: {
        tags: ['同步'],
        summary: '把收藏寄成 Excel',
        description:
          '產生 .xlsx（「庫存」與「願望清單」兩個工作表，含小計與合計），寄到登入帳號的 Email。App 送來已整理好的列：卡種名稱與價格由 App 內建的資料算出，所以和畫面上一致。每個帳號每小時最多 10 次。',
        ...authed,
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['inventory', 'wishlist'],
            properties: {
              inventory: {
                type: 'array',
                maxItems: 20000,
                items: {
                  type: 'object',
                  required: ['name', 'edition', 'finish', 'quantity'],
                  properties: {
                    name: { type: 'string' },
                    edition: { type: 'string', example: 'AMB 111' },
                    rarity: { type: 'string', example: 'U' },
                    finish: { type: 'string', example: '普卡' },
                    quantity: { type: 'integer', minimum: 0 },
                    price: { type: ['number', 'null'], description: '單價（美元），查不到為 null' },
                  },
                },
              },
              wishlist: {
                type: 'array',
                maxItems: 20000,
                items: {
                  type: 'object',
                  required: ['name', 'edition', 'finish', 'want', 'owned'],
                  properties: {
                    name: { type: 'string' },
                    edition: { type: 'string' },
                    rarity: { type: 'string' },
                    finish: { type: 'string' },
                    want: { type: 'integer', minimum: 0 },
                    owned: { type: 'integer', minimum: 0 },
                    price: { type: ['number', 'null'] },
                  },
                },
              },
              pricesUpdatedAt: { type: 'string', format: 'date-time', description: '價格資料日期，寫在表格下方' },
            },
          }),
        },
        responses: {
          200: ok('已寄出', { type: 'object', properties: { email: { type: 'string', format: 'email' } } }),
          ...badRequest,
          ...unauthorized,
          429: err('寄送太頻繁'),
          502: err('寄信失敗'),
        },
      },
    },
    '/cards/{slug}': {
      get: {
        tags: ['卡片'],
        summary: '一張卡的完整資料',
        description: '和官方 API `https://api.gatcg.com/cards/{slug}` 相同的 JSON，從我們的資料庫讀取（每天同步一次）。',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' }, example: 'lavasoul-tiger' }],
        responses: { 200: ok('卡片資料（官方格式）', { type: 'object' }), 404: err('沒有這張卡'), 502: err('官方資料庫連不上') },
      },
    },
    '/images/{uuid}.webp': {
      get: {
        tags: ['卡片'],
        summary: '縮小過的卡圖（WebP）',
        description: '版本（edition）的卡圖。`w=160` 是列表縮圖（約 10 KB），`w=500` 是原尺寸（卡片頁用）。',
        parameters: [
          { name: 'uuid', in: 'path', required: true, description: '版本的 uuid（官方圖片網址 `/cards/images/<uuid>.jpg`）', schema: { type: 'string' }, example: '30j57myje7' },
          { name: 'w', in: 'query', required: false, schema: { type: 'integer', enum: [160, 500], default: 500 } },
        ],
        responses: {
          200: { description: 'WebP 圖片', content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } },
          ...badRequest,
          404: err('沒有這張圖'),
          502: err('官方圖片連不上'),
        },
      },
    },
    '/prices': {
      get: {
        tags: ['卡片'],
        summary: 'TCGplayer 市價（每天更新）',
        description:
          '所有版本的 TCGplayer 市價（美元），格式和 App 內建的 `src/data/prices.json` 相同：`p` 是版本 uuid → [商品 id, 普卡, 閃卡]，`s` 是版本 uuid → [商品 id, 特殊閃]。資料來自 tcgcsv.com，伺服器每 6 小時檢查一次，有新資料才重新抓。支援 gzip 和 `If-None-Match`（沒變時回 304）。',
        responses: { 200: ok('價格資料', { type: 'object' }), 304: { description: '和 If-None-Match 相同，沒有變' }, 503: err('伺服器還沒抓過價格') },
      },
    },
    '/health': {
      get: { tags: ['系統'], summary: '健康檢查', responses: { 200: ok('伺服器和資料庫正常', { type: 'object', properties: { ok: { const: true } } }) } },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: '`POST /auth/verify` 拿到的 token' } },
    schemas: {
      Error: { type: 'object', required: ['error'], properties: { error: { type: 'string', example: '驗證碼不正確' } } },
      User: {
        type: 'object',
        required: ['id', 'email', 'displayName', 'createdAt'],
        properties: {
          id: { type: 'string' },
          email: { type: 'string', format: 'email' },
          displayName: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      WishlistItem: {
        type: 'object',
        required: cardRequired,
        properties: {
          ...card,
          quantity: { type: 'integer', minimum: 1, maximum: 99999, default: 1, example: 2, description: '想要的張數；省略為 1' },
        },
      },
      InventoryItem: {
        type: 'object',
        required: [...cardRequired, 'quantity'],
        properties: { ...card, quantity: { type: 'integer', minimum: 1, maximum: 99999, example: 2 } },
      },
      Collection: {
        type: 'object',
        required: ['inventory', 'wishlist'],
        properties: { inventory: { type: 'array', items: ref('InventoryItem') }, wishlist: { type: 'array', items: ref('WishlistItem') } },
      },
    },
  },
};

// Swagger UI from jsDelivr, pinned with Subresource Integrity so a changed file is refused.
const SWAGGER = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0';

export const docsHtml = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cardsenal 會員 API</title>
<link rel="stylesheet" href="${SWAGGER}/swagger-ui.css" integrity="sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc" crossorigin="anonymous">
<style>body{margin:0}.swagger-ui .topbar{display:none}</style>
</head>
<body>
<div id="docs"></div>
<script src="${SWAGGER}/swagger-ui-bundle.js" integrity="sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+" crossorigin="anonymous"></script>
<script>
SwaggerUIBundle({ url: '/openapi.json', dom_id: '#docs', deepLinking: true, persistAuthorization: false, tryItOutEnabled: true });
</script>
</body>
</html>
`;
