# Cardsenal 會員伺服器

App 的會員 API（登入、庫存與願望清單同步），跑在 Node + PostgreSQL 上。API 規格見 [../docs/member-api.md](../docs/member-api.md)；線上版在伺服器的 `/docs`（本機是 <http://localhost:3000/docs>），可以直接在網頁上登入、試打 API。商店上架用的隱私權政策和支援頁也由伺服器提供：`/privacy`、`/support`。

```
App ──HTTPS──> 這個 API（Cloud Run cardsenal-api）──> PostgreSQL（共用的 Cloud SQL，資料庫 cardsenal）
                  └─ 用 Resend 寄驗證碼信
```

## 在本機跑

不需要安裝 PostgreSQL，`npm run local` 會用 PGlite（在 Node 裡跑的真正 PostgreSQL，資料只在記憶體）：

```bash
cd server
npm install
npm run local      # API 在 http://localhost:3000，驗證碼印在終端機
                   # 也可以用測試帳號 alice@test.cardsenal.com，驗證碼 000000
npm test           # 用 App 的 API client 對伺服器做完整測試
```

要讓模擬器的 App 連本機伺服器：在專案根目錄建立 `.env.local`，寫 `EXPO_PUBLIC_API_URL=http://localhost:3000`，重開 App。

## 部署（GCP Cloud Run）

基礎設施（Cloud Run 服務、資料庫、密碼、Artifact Registry、部署帳號）由 [yuehyueh80119/infra](https://github.com/yuehyueh80119/infra) 的 Terraform 管理，產品代號 `cardsenal`。這個 repo 只負責 build 映像檔和部署：

| 環境 | GCP 專案 | 怎麼部署 |
|---|---|---|
| staging | `staging-516505` | `server/` 的變更合併到 `main` 後自動部署 |
| production | `production-516505` | Actions → **Deploy API** → Run workflow → `production`（只能從 `main`） |

流程在 [.github/workflows/deploy-api.yml](../.github/workflows/deploy-api.yml)：測試 → `docker build`（[Dockerfile](Dockerfile)）→ 推到 Artifact Registry → `gcloud run deploy cardsenal-api`（只換映像檔）→ 檢查 `/health`。

### 第一次設定

1. infra repo 的 `infra/envs/products.tf` 有 `cardsenal`，合併後 staging 建好、再手動觸發 production。
2. 從 infra 的 Terraform 輸出 `products.cardsenal` 取得 `deployer_service_account` 和 `api_url`。
3. 在這個 repo 的 GitHub → Settings → Environments 建立 `staging` 和 `production`（production 的 Deployment branches 只允許 `main`），各自加上 Variables：

   | 名稱 | 值 |
   |---|---|
   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | 該環境 infra bootstrap 輸出的 `workload_identity_provider` |
   | `GCP_SERVICE_ACCOUNT` | 該環境的 `deployer_service_account` |

4. 填入機密（Terraform 只建立佔位值 `unset`，伺服器會當成沒設定）：

   ```bash
   printf '%s' 're_xxx' | gcloud secrets versions add cardsenal-resend-api-key --data-file=- --project staging-516505
   printf '%s' '123456' | gcloud secrets versions add cardsenal-review-code --data-file=- --project production-516505  # 選填
   ```

   新版本要等下一次部署（或新的 revision）才會讀到。

### 環境變數

由 infra 設定在 Cloud Run 上，伺服器讀取：

| 變數 | 來源 |
|---|---|
| `DB_HOST` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` | infra 自動設定（`DB_HOST` 是 Cloud SQL 的 unix socket，密碼來自 Secret Manager） |
| `APP_ENV` | `staging` / `production`。`staging` 會開啟測試帳號（`*@test.cardsenal.com`，驗證碼 `000000`，見 [API 規格](../docs/member-api.md#測試帳號只在-staging-和本機)） |
| `RESEND_API_KEY` | Secret Manager `cardsenal-resend-api-key`（[Resend](https://resend.com) 寄驗證碼信用）。沒設時不寄信，驗證碼只出現在 Cloud Run 的 log |
| `REVIEW_CODE` | Secret Manager `cardsenal-review-code`（選填，App Store 審核帳號的固定 6 位數驗證碼） |
| `MAIL_FROM` / `REVIEW_EMAIL` | 選填，在 infra `products.tf` 的 `env` 設定。`MAIL_FROM` 例如 `Cardsenal <login@你的網域>`，網域要先在 Resend 驗證 |
| `CORS_ALLOWED_ORIGINS` | 選填，在 infra `products.tf` 的 `cors_allowed_origins` 設定（本機也可以用 `CORS_ORIGINS`）。允許從瀏覽器呼叫 API 的 Web 網域，逗號分隔，例如 `https://cardsenal.pages.dev`。沒設或 `*` 表示任何網域都可以 |
| `CLIENT_IP_HEADER` | 選填。API 前面另外架了可信任的代理（例如 Cloudflare）時，填它放真實 IP 的標頭，例如 `cf-connecting-ip`。沒設時取 `X-Forwarded-For` 最後一筆（Cloud Run 自己的代理加的） |

本機開發用 `DATABASE_URL`（有設就優先使用）。

### 讓 App 連過去

專案根目錄 `.env.local` 寫 `EXPO_PUBLIC_API_URL=<staging 的 api_url>`，重開 Metro。用 EAS 打包時，在 EAS 的環境變數設定同一個變數（preview 用 staging、production 用 production 的網址）。

資料表會在伺服器每次啟動時自動建立（`src/schema.sql`，可重複執行）。

## 檔案

```
src/index.ts    啟動：讀環境變數、建資料表、開 HTTP server
Dockerfile      Cloud Run 映像檔（Node 直接執行 TypeScript，不需要 build）
src/app.ts      各個 API 端點
src/schema.sql  資料表
src/merge.ts    合併規則（和 App 的 src/lib/backend/merge.ts 相同）
src/openapi.ts  API 規格（/openapi.json）和線上文件頁（/docs）
src/pages.ts    App Store / Google Play 連結的隱私權政策（/privacy）和支援頁（/support），中英文（?lang=zh|en）
src/validate.ts 輸入檢查
src/mailer.ts   用 Resend 寄驗證碼
test/           端對端測試（PGlite）
```

## 安全性

- 驗證碼與登入 token 只存雜湊值；驗證碼 10 分鐘有效、錯 5 次作廢、60 秒內不能重寄；同一 IP 的登入請求有次數限制（IP 取平台代理附加的 `X-Forwarded-For` 最後一筆，客戶端偽造的前幾筆不採用；計數存在記憶體，多個實例時各自計算）。
- 瀏覽器呼叫的 CORS 允許清單由 `CORS_ALLOWED_ORIGINS` 控制；登入用 Bearer token、不用 cookie，所以允許任何網域也不會有 CSRF 問題。
- 每個 API 都用 token 找出使用者，只能讀寫自己的資料。
- 刪除帳號會連同所有庫存、願望清單、登入紀錄一起刪除。
