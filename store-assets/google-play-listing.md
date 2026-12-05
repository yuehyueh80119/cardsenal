# Google Play Console 上架資料

Google Play Console 上 Cardsenal（套件名稱 `com.cardsenal.app`）每個欄位要填的內容。
商店說明和 App Store 用同一套文案（來源是根目錄的 `store.config.json`）；改文案時一起改。

## 0. 先知道的事

- **個人開發者帳號的封閉測試規定**：2023 年 11 月 13 日之後建立的個人帳號，要先用封閉測試讓至少 12 位測試人員連續參與 14 天，才能申請正式版上架。公司（組織）帳號沒有這個規定。
- **第一次上傳**：第一個 .aab 必須在網頁上手動上傳（之後才能用 `eas submit` 自動送）。
  .aab 下載：https://expo.dev/accounts/yueh801109/projects/cardsenal/builds/390a449c-1894-4d1f-8f64-6cb75c78dfc7
- **Play 應用程式簽署**：上傳時選用 Google 管理的應用程式簽署金鑰（預設）。EAS 產生的金鑰會成為「上傳金鑰」。

## 1. 建立應用程式

| 欄位 | 內容 |
|---|---|
| 應用程式名稱 | Cardsenal |
| 預設語言 | 中文（台灣）– zh-TW |
| 應用程式或遊戲 | 應用程式 |
| 免費或付費 | 免費 |

## 2. 主要商店資訊（中文（台灣））

| 欄位 | 內容 |
|---|---|
| 應用程式名稱 | Cardsenal |
| 應用程式圖示 | `store-assets/google-play/icon-512.png` |
| 主題圖片 | `store-assets/google-play/feature.png`（1024×500） |
| 手機螢幕截圖 | `store-assets/google-play/01-scan.png` ~ `06-database.png` |

簡短說明（47/80 字）：

```text
拍照辨識 Grand Archive 卡片，管理收藏、查看每張卡的 TCGplayer 市價。
```

完整說明：

```text
Cardsenal 是 Grand Archive 集換式卡牌的掃描與收藏管理工具。

拍一下，就認得
用相機對準卡片，在手機上離線辨識卡名與版本，也可以從相簿選照片或直接搜尋卡名。

收藏值多少，一眼就知道
依 TCGplayer 市價自動估算整個收藏的價值，普卡、閃卡、特殊閃與簽卡分開計算。

每張卡的完整資料
卡圖、效果、元素、費用、等級與生命，以及每個版本的稀有度和市價。

想要的卡，先記下來
把想要的卡加進願望清單，設定想要的數量，算好全部買齊要花多少。

全系列卡片隨你查
依元素、類型篩選所有卡片，選好版本一鍵加入庫存或願望清單。

資料在你手上
不登入也能使用，資料只存在手機上。用 Email 登入後，庫存與願望清單會在你的裝置之間同步，也能把收藏匯出成 Excel 寄到信箱。

價格為 TCGplayer 市價（美元），僅供參考。Cardsenal 與 Weebs of the Shore、Grand Archive 及 TCGplayer 無關。
```

## 3. 英文翻譯（English (United States) – en-US）

在「主要商店資訊」右上角「管理翻譯」新增英文，填：

| 欄位 | 內容 |
|---|---|
| 應用程式名稱 | Cardsenal |
| 主題圖片 | `store-assets/google-play/en/feature.png` |
| 手機螢幕截圖 | `store-assets/google-play/en/01-scan.png` ~ `06-database.png` |

Short description (80/80):

```text
Scan Grand Archive cards, track your collection and see TCGplayer market prices.
```

Full description:

```text
Cardsenal is a card scanner and collection manager for the Grand Archive trading card game.

Snap it, know it
Point your camera at a card and Cardsenal reads the card name and edition right on your phone, even offline. You can also pick a photo from your library or search by name.

See what your collection is worth
Your whole collection is valued at TCGplayer market prices, with normal, foil, special foil and collector copies counted separately.

Everything about every card
Card art, effects, element, cost, level and life, plus the rarity and market price of every edition.

Keep track of the cards you want
Add cards to your wishlist with the number you want, and see what it costs to get them all.

Look up any card
Filter every card by element and type, pick an edition and add it to your collection or wishlist in one tap.

Your data, your choice
Use it without an account and everything stays on your phone. Sign in with your email to sync your collection and wishlist between devices, or email yourself your collection as an Excel file.

Prices are TCGplayer market prices in US dollars, for reference only. Cardsenal is not affiliated with Weebs of the Shore, Grand Archive or TCGplayer.
```

## 4. 商店設定

| 欄位 | 內容 |
|---|---|
| 類別 | 應用程式 › 書籍與參考資源 |
| 標記 | 可選，例如「收藏」「工具」 |
| 電子郵件地址 | yueh80119@gmail.com |
| 網站 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/support |
| 電話 | 不填 |

## 5. 應用程式內容（政策）

| 項目 | 回答 |
|---|---|
| 隱私權政策 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/privacy |
| 廣告 | 否，不含廣告 |
| 應用程式存取權 | 部分功能受限。說明見下方 |
| 內容分級 | 見第 6 節 |
| 目標對象 | 13–15、16–17、18 歲以上（不勾 13 歲以下）；不會吸引兒童 |
| 新聞應用程式 | 否 |
| 資料安全性 | 見第 7 節 |
| 政府應用程式 | 否 |
| 金融功能 | 無 |
| 健康 | 無 |
| 廣告 ID | 否，不使用廣告 ID |

應用程式存取權的指示（新增一組）：

| 欄位 | 內容 |
|---|---|
| 名稱 | Sign-in |
| 使用者名稱 | review@cardsenal.com |
| 密碼 | 正式環境 `cardsenal-review-code` 的 6 位數登入碼（自己填） |

其他資訊：

```text
Signing in is optional; scanning and the collection work without an account. To test sign-in and sync: Settings > "Sign in / Sign up", enter review@cardsenal.com, then enter the 6-digit code above as the verification code (no email is sent for this account).
```

## 6. 內容分級問卷（IARC）

| 問題 | 回答 |
|---|---|
| 類別 | 其他所有應用類型；卡片資料和卡圖是線上內容（不是 App 內建） |
| 暴力 | 卡圖有奇幻風格的角色和武器，沒有寫實或血腥暴力；問到奇幻／卡通暴力時照實勾「有，輕微」 |
| 性、裸露 | 否（2026-12-05 決定：卡圖造型不算性內容。答「有」會被標成 12+ 和「色情內容」） |
| 粗俗語言、菸酒藥物、賭博 | 否 |
| 使用者互動、分享位置、使用者產生的內容 | 否（收藏只有自己看得到） |
| 數位購買 | 否 |

## 7. 資料安全性

| 問題 | 回答 |
|---|---|
| 是否收集或分享必要的使用者資料 | 是 |
| 傳輸中的資料是否加密 | 是（HTTPS） |
| 使用者能否要求刪除資料 | 是 |
| 刪除帳號的網址 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/privacy（「刪除帳號與資料」一節） |

收集的資料（都**不分享**給第三方）：

| 資料類型 | 是否必要 | 用途 |
|---|---|---|
| 個人資訊 › 電子郵件地址 | 選填（使用者可選擇是否登入） | 應用程式功能、帳戶管理 |
| 個人資訊 › 姓名（帳號顯示名稱） | 選填 | 應用程式功能、帳戶管理 |
| 應用程式活動 › 其他使用者產生的內容（庫存與願望清單） | 選填 | 應用程式功能 |

不收集：位置、照片和影片（只在手機上辨識，不上傳）、裝置 ID、應用程式效能、財務資訊。

## 8. 發布

1. 測試 › 內部測試 › 建立新版本，上傳 .aab，版本名稱 `1.0.0 (2)`。
2. 個人帳號：測試 › 封閉測試，加入至少 12 位測試人員，持續 14 天後再申請正式版。
3. 正式版：選國家／地區（建議全部，中國不在 Google Play 範圍內），送審。

### 版本資訊（建立版本時貼上，每種語言上限 500 字）

```text
<zh-TW>
Cardsenal 第一版上線！
・拍照辨識 Grand Archive 卡片，支援離線辨識
・依 TCGplayer 市價估算收藏價值，普卡、閃卡分開計算
・查看每張卡的完整資料、各版本稀有度和市價
・願望清單，算好買齊要花多少
・用 Email 登入，就能在不同裝置同步收藏，或把收藏匯出成 Excel
</zh-TW>
<en-US>
Welcome to the first release of Cardsenal!
• Scan Grand Archive cards, even offline
• See what your collection is worth at TCGplayer market prices, with normal and foil copies counted separately
• Full details for every card, with the rarity and price of each edition
• Wishlist that shows what it costs to get every card you want
• Sign in with your email to sync between devices or export your collection to Excel
</en-US>
```
