# Cardsenal

用手機相機掃描 Grand Archive 實體卡片，辨識卡名並從官方資料庫取得卡片資料，並記錄自己的卡片庫存。

底部有五個分頁：**庫存**（收藏的卡片與數量）、**願望清單**、**掃描**（預設開啟）、**資料庫**（瀏覽全部卡片，可篩選元素與類型）、**設定**（含會員帳號）。

## 運作方式

1. `expo-camera` 拍下卡片，或用 `expo-image-picker` 從相簿選取照片
2. 本機模組 `modules/card-ocr` 在手機上離線辨識文字：iOS 用 Apple Vision，Android 用 Google ML Kit
3. `src/lib/match.ts` 把辨識出的文字和內建的卡名索引（`src/data/card-index.json`，共 2,535 張）做模糊比對，可容忍 OCR 錯字、卡名換行；卡片底部印有系列與卡號（例如 `DOA Alter • EN-242 U`），讀到時會一併判斷是哪個版本，可容忍數字誤讀（如 `E-2A2`）
4. 點選結果後，從官方 API `https://api.gatcg.com/cards/{slug}` 取得完整資料（卡圖、類型、元素、費用、數值、效果、各版本與稀有度）

辨識失敗時可以改用「手動搜尋」。模擬器沒有相機，可以用「相簿」選卡片圖片來測試（`xcrun simctl addmedia booted card.jpg`）。開發版的結果面板會顯示 `[dev] OCR` 原始文字，方便除錯。

## 執行

這個 app 用到原生模組（相機、文字辨識），**不能用 Expo Go**，需要 development build：

```bash
npm install
npm run ios       # 需要 Xcode 和 CocoaPods（npx expo run:ios），可在模擬器上執行
npm run android   # 需要 Android Studio（npx expo run:android）
```

沒有安裝 Xcode / Android Studio 的話，可以用 EAS 雲端打包：`npx eas-cli@latest build --profile development`。

### EAS 打包與 OTA 更新

EAS 專案是 `@yueh801109/cardsenal`。`eas.json` 有三種打包設定，各自對應 EAS 上的環境變數和更新頻道：

| profile | 用途 | API（EAS 環境變數 `EXPO_PUBLIC_API_URL`） | 更新頻道 |
|---|---|---|---|
| `development` | 開發版（dev client） | staging | `development` |
| `preview` | 內部測試版 | staging | `preview` |
| `production` | App Store / Google Play | production | `production` |

只改 JS 或圖片時，不用重新打包，直接推 OTA 更新（使用者下次開 App 時下載，再下一次開啟時生效）：

```bash
npx eas-cli@latest update --channel production --environment production --message "說明這次改了什麼"
```

- `runtimeVersion` 用 `fingerprint`：原生程式（原生模組、`app.json` 裡影響原生的設定）一有變動，版本就會改變，舊版 App 收不到需要新原生程式的更新。這種改動要重新打包（`eas build --profile production`）並送審。
- 版本號由 EAS 管理（`appVersionSource: remote`），production 打包時 build number 自動加一。

### Web 版

`npx expo start --web` 在瀏覽器開發（掃描需要原生文字辨識，Web 版只能手動搜尋）。開發時請從 `http://localhost:8081/inventory` 這類網址進入，不要開根目錄 `/`：開發伺服器對根目錄不會加上下面說的兩個標頭，庫存會讀不到也存不進去。Web 版是單頁應用（`app.json` 的 `web.output: "single"`），可以輸出成純靜態檔放到 Cloudflare Pages：

```bash
EXPO_PUBLIC_API_URL=<API 網址> npx expo export -p web   # 產生 dist/；API 網址在建置時寫進程式碼
npx wrangler pages deploy dist --project-name cardsenal
```

也可以在 Cloudflare 控制台把 Pages 連到這個 repo：建置指令 `npx expo export -p web`、輸出目錄 `dist`、環境變數 `EXPO_PUBLIC_API_URL`。

- 庫存存在 expo-sqlite，Web 版需要 `SharedArrayBuffer`，所以要送 `Cross-Origin-Embedder-Policy: credentialless` 和 `Cross-Origin-Opener-Policy: same-origin` 兩個標頭：開發時由 `metro.config.js` 加上，部署時由 `public/_headers`（export 時會複製到 `dist/`）讓 Cloudflare 加上。
- Web 網域確定後，把它加進 infra `products.tf` 的 `cors_allowed_origins`（API 讀 `CORS_ALLOWED_ORIGINS`）（見 [server/README.md](server/README.md#環境變數)）。

## 語言

App 會依手機的語言顯示繁體中文或英文（手機語言是中文就用繁中，其他都用英文），伺服器的錯誤訊息、驗證碼信和 Excel 也跟著 App 的語言。文字寫在各畫面裡，用 `tr('中文', 'English')`（`src/lib/i18n.ts`）；App 名稱和相機、相簿權限說明在 `locales/`。卡名、卡片效果等官方資料只有英文。

## 會員功能

在「設定」登入（Email 驗證碼，不用密碼）。登入後庫存與願望清單會自動同步到雲端；重新安裝或換手機後登入同一帳號，雲端資料會合併回來。「會員資料」頁可以改暱稱、立即同步、登出、刪除帳號。

- **測試模式**（目前預設）：沒有伺服器，App 內用假資料模擬（`src/lib/backend/mock.ts`）。任何 Email 都能登入，驗證碼固定 `123456`；新帳號的「雲端」預設有幾張範例卡，用來看合併後的畫面。
- **正式伺服器**：在 [`server/`](server/README.md)（Node + PostgreSQL），部署在 GCP Cloud Run（staging / production），基礎設施由 [infra repo](https://github.com/yuehyueh80119/infra) 管理，步驟見 server/README.md。部署後把 `.env.example` 複製成 `.env.local`、填入 `EXPO_PUBLIC_API_URL`，重開 Metro 就會改連伺服器。API 規格見 [docs/member-api.md](docs/member-api.md)。

## 價格

卡片資料頁、庫存（含估計市值）、資料庫和掃描結果會顯示 TCGplayer 市價（美元，普卡與閃卡）。

- 來源是 [tcgcsv.com](https://tcgcsv.com)，每天同步一次 TCGplayer 的資料。它要求 App 不要直接呼叫，所以價格是用 `npm run build-prices` 下載後打包進 App（`src/data/prices.json`），要更新價格就重跑這個指令再發版。
- TCGplayer 的系列代號和官方不同（例如 `AMB1E` 對 `AMB`），`scripts/tcg-match.mjs` 用卡名 + 卡號 + 稀有度自動對應；約 99% 的版本對得到，剩下多半是 TCGplayer 卡號不同的宣傳卡。
- 之後架好伺服器，可以改成伺服器每天跑一次同樣的腳本、App 向伺服器取價格，就不用發版。

## 其他指令

```bash
npm test             # 測試卡名比對邏輯
npm run build-index  # 新系列發售後，重新下載卡名索引
npm run build-prices # 更新 TCGplayer 價格（先跑 build-index）
npx tsc --noEmit     # 型別檢查
npx expo lint
```

## 結構

```
src/app/(tabs)/_layout.tsx        底部分頁（原生 tab bar）
src/app/(tabs)/inventory/         庫存分頁
src/app/(tabs)/wishlist/          願望清單分頁
src/app/(tabs)/index.tsx          掃描分頁
src/app/(tabs)/database/          資料庫分頁
src/app/(tabs)/settings/          設定分頁（含帳號）
src/app/sign-in.tsx       會員登入（Email 驗證碼）
src/app/account.tsx       會員資料（暱稱、同步、登出、刪除帳號）
src/app/search.tsx        手動搜尋
src/app/card/[slug].tsx   卡片資料
src/lib/match.ts          OCR 文字 → 卡名比對
src/lib/ocr.ts            呼叫文字辨識模組
modules/card-ocr/         原生文字辨識（iOS: Vision / Android: ML Kit）
src/lib/api.ts            官方 API
src/lib/prices.ts         TCGplayer 價格（讀 src/data/prices.json）
server/                   會員 API 伺服器（Node + PostgreSQL，部署在 GCP Cloud Run）
.github/workflows/        CI（PR 檢查）、Deploy API（部署到 Cloud Run）
src/lib/inventory.ts      庫存、願望清單與設定（存在手機上，expo-sqlite/kv-store）
src/lib/catalog.ts        資料庫分頁的篩選
src/lib/auth.ts           登入狀態與自動同步
src/lib/backend/          會員後端：types（介面）、mock（測試模式）、api（正式伺服器）、merge（合併規則）
scripts/build-card-index.mjs  產生卡名索引
assets/brand/             品牌圖檔（見下方）
```

## 品牌圖檔

`assets/brand/` 是 logo 的原始檔，黑金配色：

- `cardsenal-mark.svg`：圖案本身（取景框 + 疊卡 + 寶石），透明底
- `cardsenal-icon.svg` / `.png`：圓角 App 圖示
- `cardsenal-icon-square.svg`：方形滿版，產生 `assets/images/icon.png`（iOS 和 Android 會自己切圓角）
- `cardsenal-logo-horizontal-gold.png`：網站橫幅 logo，給深色底用
- `cardsenal-logo-horizontal-dark.png`：網站橫幅 logo，給淺色底用

字樣用 Google Fonts 的 [Cinzel](https://fonts.google.com/specimen/Cinzel)（SemiBold，字距 0.08em）。`assets/images/` 裡的 App 圖示、Android 圖示、啟動畫面和 favicon 都是從這些 SVG 輸出的；改了圖示要重新打包 App（原生設定），只按 Reload 不會更新。

