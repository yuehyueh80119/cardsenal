# cardsenal.com（Cloudflare Worker）

cardsenal.com 的網域和 DNS 在 Cloudflare。網站內容（介紹頁 `/`、功能與教學 `/guide`、`/privacy`、`/support`，以及 `/site/` 底下的圖片）由正式環境的 Cloud Run API 提供。[worker.js](worker.js) 負責把 cardsenal.com 的請求轉送過去。

- `www.cardsenal.com` 會轉到 `cardsenal.com`。
- `/robots.txt` 由 Worker 直接回覆（允許所有爬蟲），X 等網站產生分享預覽前會先讀它。
- 只轉送上面那幾個頁面。其他路徑回首頁，非 GET 請求回 405。
- App 呼叫 API 仍然走 run.app 的網址，不經過這裡。

Worker 是在 Cloudflare 後台手動設定的，不在 Terraform 裡。改了 worker.js 之後，要把新內容貼回後台再部署一次。

## 第一次設定

先確定正式環境已經部署了介紹頁：打開 Cloud Run 網址的 `/`，看到的應該是網頁，而不是 `{"ok":true}`。

1. 登入 Cloudflare → 左側選單「Workers & Pages」→「Create」→ 選「Start with Hello World」（或 Create Worker）。
2. 名稱填 `cardsenal-site` →「Deploy」。
3. 部署完成後按「Edit code」，把 worker.js 的內容整個貼上，取代原本的程式碼 →「Deploy」。
4. 回到這個 Worker 的「Settings」→「Domains & Routes」→「Add」→「Custom domain」，填 `cardsenal.com`，然後新增。
5. 重複第 4 步，新增 `www.cardsenal.com`。

新增 Custom domain 時，Cloudflare 會自動建立 DNS 記錄和 HTTPS 憑證，通常幾分鐘內生效。Resend 寄信用的 DNS 記錄（MX、TXT）不受影響。

## 確認

- https://cardsenal.com/ → 介紹頁
- https://cardsenal.com/support?lang=en → 英文支援頁
- https://www.cardsenal.com/ → 轉到 https://cardsenal.com/
