# App Review 回覆（Guideline 2.1 Information Needed，2026-12-05）

Apple 要求在 App Store Connect →「App 審查資訊」→「備註」補上 6 項資料，然後重新送審。

## 1. 螢幕錄影（你自己錄）

規定：實體 iPhone、最新版 iOS、從「打開 App」開始錄，用的是送審的那個版本（TestFlight 安裝的正式版，不是開發版）。

錄影順序（約 2–3 分鐘）：

1. 從主畫面點開 Cardsenal（第一次開會跳出相機權限，按允許）。
2. 掃描分頁：對準一張實體卡 → 辨識出卡名 → 進卡片頁看資料、版本和市價 → 加入庫存。
3. 收藏分頁：看到總價值，普卡 / 閃卡分開。
4. 願望清單：加一張卡、設定數量，看到買齊要花多少。
5. 卡表 / 搜尋：用元素篩選、搜尋卡名。
6. 設定 → 帳號 → 登入 / 註冊：輸入 Email → 收信拿驗證碼 → 登入成功（建議用你自己的另一個信箱，不要用 review@cardsenal.com）。
7. 設定 → 帳號 → 刪除帳號 → 確認 → 回到未登入狀態。

錄法：控制中心 → 螢幕錄製。錄好後在「App 審查」的訊息回覆裡附上影片檔；檔案太大的話，上傳到 YouTube（不公開）或 Google Drive（知道連結的人可檢視），把連結貼在備註第 1 點。

## 2–6. 貼進「備註」的文字

```text
1. Screen recording
Recorded on a physical iPhone running the latest iOS, starting from app launch: [LINK – also attached to our reply]
It shows card scanning, card details, collection value, wishlist, card search, account sign-up/sign-in with an email code, and account deletion (Settings > Account > Delete account).

2. Purpose and audience
Cardsenal is a card scanner and collection manager for players and collectors of the Grand Archive trading card game. Collectors own hundreds of cards in many editions and finishes, and it is hard to know which cards they have and what the collection is worth. Cardsenal identifies a card from a photo, keeps track of the collection and a wishlist, and estimates their value from TCGplayer market prices. The app is free, has no ads and no in-app purchases.

3. How to use the main features
- No account is needed. All scanning and collection features work without signing in.
- Scan: open the Scan tab and point the camera at a Grand Archive card. Without a physical card, choose a card photo from Photos or use Search.
- Tap a card to see its details and the price of each edition, then add it to the collection or wishlist.
- Optional account: Settings > Sign in / Sign up. Demo account: review@cardsenal.com with the 6-digit code in the Password field (no email is sent for this account). Signing in syncs the collection and wishlist between devices and lets the user email the collection to themselves as an Excel file.
- Account deletion: Settings > Account > Delete account.

4. External services
- Our own server on Google Cloud (Cloud Run + Cloud SQL, Taiwan region): accounts, sync, and a cached copy of the card database.
- Official Grand Archive card database (api.gatcg.com), published by Weebs of the Shore: card names, text and images.
- Resend: sends sign-in codes and the Excel export email.
- Expo (EAS Update): checks for app updates.
- Card recognition runs on the device with Apple's Vision framework. Photos are not uploaded.
- TCGplayer market prices are bundled in the app; the app does not connect to TCGplayer.
No AI services, payment processors or analytics are used.

5. Regional differences
The app works the same in all regions. The interface is available in English and Traditional Chinese.

6. Third-party material
Cardsenal is an unofficial fan-made tool and says so in the app description and on the support page. Card names, text and images come from the official Grand Archive card database (api.gatcg.com), a public API with a published OpenAPI specification, and are shown only so users can identify and catalogue cards they own. Before submitting, we asked on the official Grand Archive Discord server whether an app may use this API and its card images on the App Store. The reply in that channel was that the API is public because they want people to use it, and that using it in an App Store app should be fine (screenshot attached). As suggested there, the app reads the data through our own server rather than calling api.gatcg.com directly. All rights to the cards belong to Weebs of the Shore. Prices are TCGplayer market prices, for reference only.
```

## 注意：第 6 點

依據是官方 Discord 上 Pichu 的回覆（2026-12-04）。看不出 Pichu 的身分組，所以備註只寫「在官方伺服器得到的回覆」，沒說是官方人員。
回覆審查時，附上這段對話的截圖。截圖要看得到伺服器名稱、頻道和完整日期。
這不算正式的書面授權，Apple 還是有可能用 Guideline 5.2.2 要求更正式的證明。到時候再寫信給 Weebs of the Shore。

# App Review 回覆（Guideline 5.1.1(iv)，2026-12-08）

被拒原因：相機權限視窗跳出前的說明頁，按鈕寫「Allow camera」。Apple 要求改成「Continue」或「Next」。

修正內容：按鈕改成「繼續 / Continue」；已拒絕權限時顯示「前往設定開啟 / Open Settings」；說明頁和系統權限視窗的文字改成說明用途。

上傳新 build 後，在「App 審查」的訊息裡回覆：

```text
Thank you for the review. The screen shown before the camera permission request now uses a "Continue" button instead of "Allow camera". If the user has denied camera access, the screen offers a button that opens the Settings app. We also updated the camera purpose string to explain how the camera is used.
```
