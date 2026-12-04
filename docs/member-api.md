# 會員伺服器 API 規格

App 的會員功能透過這組 REST API 和伺服器溝通（`src/lib/backend/api.ts`）。伺服器的實作在 [`server/`](../server/README.md)（Node + PostgreSQL，部署在 GCP Cloud Run）。
在 `.env.local` 設定 `EXPO_PUBLIC_API_URL` 後就會改連這台伺服器；沒設定時使用 App 內的測試模式（`src/lib/backend/mock.ts`，驗證碼固定 `123456`）。

**線上版（可以直接試打）**：伺服器的 `/docs`，例如 staging 的 <https://cardsenal-api-ihbua7n4bq-de.a.run.app/docs>。規格檔在 `/openapi.json`（[`server/src/openapi.ts`](../server/src/openapi.ts)）。

- 所有請求與回應都是 JSON。
- 登入後的請求帶 `Authorization: Bearer <token>`；token 無效或過期回 `401`。
- 錯誤回應：`{ "error": "給使用者看的訊息" }`，搭配 4xx/5xx 狀態碼。
- 語言：App 送 `Accept-Language`（`zh-TW` 或 `en`），錯誤訊息、驗證碼信和匯出的 Excel 會用同一種語言；沒有這個標頭時用中文。

## 資料型別

```ts
User = { id: string, email: string, displayName: string, createdAt: string /* ISO */ }

InventoryItem = {
  key: string,          // `${slug}:${editionUuid}`，閃卡再加 `:foil`；同一使用者內唯一
  slug: string,         // 官方 API 的卡片 slug，例如 "lavasoul-tiger"
  name: string,
  editionUuid: string,  // 官方 API 的 edition uuid
  editionLabel: string, // 例如 "AMB 111"
  rarity: string,       // 例如 "U"、"CSR"
  image: string,        // 例如 "/cards/images/30j57myje7.jpg"
  foil?: boolean,       // 閃卡；沒有這個欄位 = 一般版（舊資料）
  quantity: number,     // >= 1
  addedAt: number       // epoch 毫秒
}

WishlistItem = InventoryItem 去掉 quantity

CloudData = { inventory: InventoryItem[], wishlist: WishlistItem[], syncedAt: string /* ISO */ }
```

卡片本身的資料（效果、圖片等）不存在這台伺服器，一律由 App 向 Grand Archive 官方 API 取得；伺服器只存使用者自己的紀錄。

## 端點

| 方法 | 路徑 | 請求 | 回應 |
|---|---|---|---|
| POST | `/auth/code` | `{ email }` | `204`。寄出一次性驗證碼（建議 6 位數、10 分鐘有效、限制重寄頻率） |
| POST | `/auth/verify` | `{ email, code }` | `{ token, user }`。第一次登入自動建立帳號 |
| PATCH | `/me` | `{ displayName }` | `User` |
| POST | `/sync` | `{ mode, inventory, wishlist }` | `CloudData`（同步後的完整雲端資料） |
| GET | `/collection` | — | `{ inventory, wishlist }`（目前的庫存和願望清單） |
| GET | `/inventory` | — | `InventoryItem[]` |
| PUT | `/inventory/:key` | `InventoryItem` | `InventoryItem`。新增或更新一張卡（整筆取代） |
| DELETE | `/inventory/:key` | — | `204`。移除一張卡（不存在也回 `204`） |
| DELETE | `/inventory` | — | `204`。清空庫存 |
| GET | `/wishlist` | — | `WishlistItem[]` |
| PUT | `/wishlist/:key` | `WishlistItem` | `WishlistItem` |
| DELETE | `/wishlist/:key` | — | `204` |
| DELETE | `/wishlist` | — | `204`。清空願望清單 |
| DELETE | `/me` | — | `204`。刪除帳號與所有雲端資料（App Store 規定必須能在 App 內刪除帳號） |
| POST | `/export/email` | `{ inventory, wishlist, pricesUpdatedAt? }`（已整理好的列，見下） | `{ email }`。產生 Excel 寄到帳號的 Email；每個帳號每小時最多 10 次 |

### `/export/email`

庫存頁的「寄 Excel 到信箱」。卡種名稱和 TCGplayer 價格都在 App 內建的資料裡，所以由 App 把要印的列送來（`src/lib/export.ts`），伺服器只負責產生 .xlsx（`server/src/xlsx.ts`，不用任何套件）並用 Resend 寄出：

- 庫存列：`{ name, edition, rarity, finish, quantity, price }`；願望清單列：`{ name, edition, rarity, finish, want, owned, price }`。`price` 是美元單價，查不到為 `null`。
- 檔案有「庫存」與「願望清單」兩個工作表，依普卡、閃卡、特殊閃、簽卡排序；小計是 `數量 × 單價` 的公式，最後一列是合計。

### 逐張卡片的 API

- 網址裡的 `:key` 要用 `encodeURIComponent` 編碼（`:` → `%3A`）。body 可以省略 `key`；有帶的話必須和網址一致，也必須等於 `slug:editionUuid`（閃卡加 `:foil`），否則回 `400`。
- `PUT` 是整筆取代：App 每次送出卡片目前的完整狀態（例如數量 3 就送 `quantity: 3`，不是「加 1」），所以重送同一個請求不會出錯。
- App 的用法（`src/lib/auth.ts`）：在裝置上改了什麼，就把差異排進佇列（`src/lib/backend/changes.ts`，同一張卡只留最後一次），0.5 秒後依序送出；沒網路時佇列存在裝置上，下次同步再送。開啟 App、回到前景、按「立即同步」時，先送完佇列，再用 `GET /collection` 拿其他裝置的修改。
- 這支裝置第一次同步仍用 `POST /sync` 的 `merge`。

### `/sync` 的規則

- `mode: "merge"`：這支裝置第一次同步（剛登入、或重新安裝後登入）。伺服器把雲端資料和裝置資料合併後存回並回傳：
  - 庫存：同一個 `key` 兩邊都有時取**較大的數量**（不相加，避免重複計算），`addedAt` 取較早的
  - 願望清單：取聯集；已經在庫存裡的卡從願望清單移除
- `mode: "push"`：裝置資料直接取代雲端資料。App 現在改用逐張卡片的 API，不再送 `push`；保留給舊版 App。

合併邏輯在 App 端的對應實作是 `src/lib/backend/merge.ts`，伺服器請用相同規則。

> 改用逐張卡片的 API 後，兩支手機改不同的卡不會互相覆蓋；只有同一張卡同時被改時，後送到的為準。

## 測試帳號（只在 staging 和本機）

不寄信也能登入的固定帳號，驗證碼一律 `000000`。帳號第一次建立時會放入範例卡片；之後的修改會保留，在 App 裡刪除帳號就會重新開始。

| Email | 內容 |
|---|---|
| `alice@test.cardsenal.com` | 庫存 5 筆（含一張閃卡）、願望清單 2 筆 |
| `bob@test.cardsenal.com` | 庫存 1 筆 |
| `carol@test.cardsenal.com` | 空的，用來試「裝置上已有卡片時第一次登入的合併」 |

範例資料在 [`server/src/test-accounts.ts`](../server/src/test-accounts.ts)。伺服器在 `APP_ENV=staging`，或在本機（`APP_ENV=local` 且不在 Cloud Run 上）時才開啟；production 永遠不開。

## PostgreSQL 結構

見 [`server/src/schema.sql`](../server/src/schema.sql)。`on delete cascade` 讓 `DELETE /me` 刪掉 `users` 那一列時，所有相關資料一起刪除。
