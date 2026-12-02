# Cardsenal 會員伺服器

App 的會員 API（登入、庫存與願望清單同步），跑在 Node + PostgreSQL 上。API 規格見 [../docs/member-api.md](../docs/member-api.md)。

```
App ──HTTPS──> 這個 API（Railway 服務）──> PostgreSQL（Railway 資料庫）
                  └─ 用 Resend 寄驗證碼信
```

## 在本機跑

不需要安裝 PostgreSQL，`npm run local` 會用 PGlite（在 Node 裡跑的真正 PostgreSQL，資料只在記憶體）：

```bash
cd server
npm install
npm run local      # API 在 http://localhost:3000，驗證碼印在終端機
npm test           # 用 App 的 API client 對伺服器做完整測試
```

要讓模擬器的 App 連本機伺服器：在專案根目錄建立 `.env.local`，寫 `EXPO_PUBLIC_API_URL=http://localhost:3000`，重開 App。

## 部署到 Railway

1. **建立專案與資料庫**：在 Railway 新增一個 Project（或用現有的），按「+ New → Database → PostgreSQL」。
2. **建立 API 服務**，二選一：
   - **GitHub**（建議）：把專案推到 GitHub，「+ New → GitHub Repo」選這個 repo，然後在服務的 Settings 把 **Root Directory 設成 `/server`**。之後每次 push 會自動部署。
   - **CLI**：安裝 Railway CLI（`brew install railway`），`railway login`，在 `server/` 資料夾裡 `railway link` 選專案，再 `railway up`。
3. **設定環境變數**（API 服務的 Variables）：

   | 變數 | 值 |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}`（引用資料庫，走 Railway 內網） |
   | `RESEND_API_KEY` | [Resend](https://resend.com) 的 API key（寄驗證碼信用） |
   | `MAIL_FROM` | 寄件人，例如 `Cardsenal <login@你的網域>`；網域要先在 Resend 驗證 |
   | `REVIEW_EMAIL` / `REVIEW_CODE` | （選填）給 App Store 審核用的帳號與固定 6 位數驗證碼 |

   沒設 `RESEND_API_KEY` 時不會寄信，驗證碼只會出現在 Railway 的 Deploy Logs，只適合自己測試。
4. **開放網址**：API 服務的 Settings → Networking → Generate Domain，會得到 `https://xxx.up.railway.app`。打開 `/health` 應該看到 `{"ok":true}`。
5. **讓 App 連過去**：專案根目錄 `.env.local` 寫 `EXPO_PUBLIC_API_URL=https://xxx.up.railway.app`，重開 Metro。用 EAS 打包正式版時，把同一個變數設在 EAS 的環境變數裡。

資料表會在伺服器每次啟動時自動建立（`src/schema.sql`，可重複執行）。

## 檔案

```
src/index.ts    啟動：讀環境變數、建資料表、開 HTTP server
src/app.ts      各個 API 端點
src/schema.sql  資料表
src/merge.ts    合併規則（和 App 的 src/lib/backend/merge.ts 相同）
src/validate.ts 輸入檢查
src/mailer.ts   用 Resend 寄驗證碼
test/           端對端測試（PGlite）
```

## 安全性

- 驗證碼與登入 token 只存雜湊值；驗證碼 10 分鐘有效、錯 5 次作廢、60 秒內不能重寄；同一 IP 的登入請求有次數限制。
- 每個 API 都用 token 找出使用者，只能讀寫自己的資料。
- 刪除帳號會連同所有庫存、願望清單、登入紀錄一起刪除。
