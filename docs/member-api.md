# 會員伺服器 API 規格

App 的會員功能透過這組 REST API 和伺服器溝通（`src/lib/backend/api.ts`）。伺服器的實作在 [`server/`](../server/README.md)（Node + PostgreSQL，部署在 GCP Cloud Run）。
在 `.env.local` 設定 `EXPO_PUBLIC_API_URL` 後就會改連這台伺服器；沒設定時使用 App 內的測試模式（`src/lib/backend/mock.ts`，驗證碼固定 `123456`）。

- 所有請求與回應都是 JSON。
- 登入後的請求帶 `Authorization: Bearer <token>`；token 無效或過期回 `401`。
- 錯誤回應：`{ "error": "給使用者看的中文訊息" }`，搭配 4xx/5xx 狀態碼。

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
| DELETE | `/me` | — | `204`。刪除帳號與所有雲端資料（App Store 規定必須能在 App 內刪除帳號） |

### `/sync` 的規則

- `mode: "merge"`：這支裝置第一次同步（剛登入、或重新安裝後登入）。伺服器把雲端資料和裝置資料合併後存回並回傳：
  - 庫存：同一個 `key` 兩邊都有時取**較大的數量**（不相加，避免重複計算），`addedAt` 取較早的
  - 願望清單：取聯集；已經在庫存裡的卡從願望清單移除
- `mode: "push"`：之後的同步。裝置資料直接取代雲端資料。

合併邏輯在 App 端的對應實作是 `src/lib/backend/merge.ts`，伺服器請用相同規則。

> 這是第一版的簡化規則：同一帳號在兩支手機上**同時**修改時，後同步的會覆蓋先同步的。之後若需要多裝置即時同步，再改成每筆紀錄帶 `updated_at`、以逐筆最後寫入為準。

## PostgreSQL 結構

見 [`server/src/schema.sql`](../server/src/schema.sql)。`on delete cascade` 讓 `DELETE /me` 刪掉 `users` 那一列時，所有相關資料一起刪除。
