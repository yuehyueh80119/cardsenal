# App Store Connect 上架資料

App Store Connect 上 Cardsenal（App ID 6843043744，Bundle ID `com.cardsenal.app`）每個欄位要填的內容。
商店文案的來源是根目錄的 `store.config.json`；改文案時兩邊一起改。
`eas metadata:push`（測試版）目前只能更新類別，其他欄位要在網頁上填。

## 1. App 資訊

| 欄位 | 內容 |
|---|---|
| 主要語言 | 繁體中文 |
| 類別 | 主要：參考；次要：工具程式 |
| 版權 | 2026 Yueh Huang |
| 內容版權 | App 會顯示第三方內容（Grand Archive 的卡片資料與卡圖）。這一題要由你確認是否有使用權利；可參考 Weebs of the Shore 的粉絲內容政策 |

## 2. 商店頁（每個語言各填一次）

截圖：繁體中文頁上傳 `store-assets/app-store-6.3/`，英文頁上傳 `store-assets/app-store-6.3/en/`（1206×2622）。
App Store Connect 要求 6.9 吋尺寸時，改用 `store-assets/app-store/`（1320×2868）。

### 繁體中文

| 欄位 | 內容 |
|---|---|
| 名稱 | Cardsenal |
| 副標題 | Grand Archive 卡片掃描與收藏 |
| 支援網址 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/support?lang=zh |
| 隱私權政策網址 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/privacy?lang=zh |
| 行銷網址 | （不填） |

宣傳文字：

```text
拍一下就認出 Grand Archive 卡片，收藏值多少一眼就知道。
```

描述：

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

關鍵字（直接貼，已用逗號分隔，54/100 字元）：

```text
Grand Archive,GA,集換式卡牌,TCG,卡牌,卡片掃描,收藏,卡價,市價,閃卡,願望清單,卡表
```

### English (U.S.)

| 欄位 | 內容 |
|---|---|
| 名稱 | Cardsenal |
| 副標題 | Grand Archive card scanner |
| 支援網址 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/support?lang=en |
| 隱私權政策網址 | https://cardsenal-api-jkasqhfdnq-de.a.run.app/privacy?lang=en |
| 行銷網址 | （不填） |

宣傳文字：

```text
Snap a Grand Archive card to identify it, and see what your whole collection is worth at a glance.
```

描述：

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

關鍵字（直接貼，已用逗號分隔，94/100 字元）：

```text
Grand Archive,GA,TCG,trading card,card scanner,collection,card price,foil,wishlist,binder,deck
```

## 3. 年齡分級

照實申報：卡圖有奇幻風格的戰鬥和部分性感的角色造型。

| 問題 | 回答 |
|---|---|
| 卡通或奇幻暴力 | 偶爾／輕微 |
| 成熟或暗示性主題 | 偶爾／輕微 |
| 其他暴力、性、裸露、恐怖、粗俗、菸酒藥物、醫療資訊 | 無 |
| 模擬賭博、賭博、競賽 | 無／否 |
| 不受限制的網頁存取 | 否 |
| 使用者產生的內容、私訊或聊天 | 否（收藏只有自己看得到） |
| 廣告 | 否 |
| 家長控制、年齡驗證 | 否 |

## 4. App 隱私權（資料收集問卷）

是否收集資料：**是**。是否用於追蹤：**全部否**。

| 資料類型 | 用途 | 與使用者身分連結 | 用於追蹤 |
|---|---|---|---|
| 聯絡資訊 → Email 地址 | App 功能 | 是 | 否 |
| 聯絡資訊 → 姓名（帳號的顯示名稱） | App 功能 | 是 | 否 |
| 使用者內容 → 其他使用者內容（庫存與願望清單） | App 功能 | 是 | 否 |

不用勾的：照片（只在手機上辨識，不上傳）、位置、識別碼、使用資料、診斷資料（App 沒有分析或當機回報工具）。
只有登入的使用者會被收集上面三項；不登入時不收集任何資料。

隱私權政策網址：https://cardsenal-api-jkasqhfdnq-de.a.run.app/privacy

## 5. 價格與銷售範圍

免費，所有國家或地區。

## 6. App 審查資訊

| 欄位 | 內容 |
|---|---|
| 需要登入 | 勾選 |
| 使用者名稱 | review@cardsenal.com |
| 密碼 | 正式環境 Secret Manager `cardsenal-review-code` 的 6 位數登入碼（自己填，不要寫進 repo） |
| 聯絡人姓名、電話、Email | 自己填 |

備註：

```text
Signing in is optional: the app works without an account. To test sign-in and cloud sync, open Settings, tap "Sign in / Sign up", enter review@cardsenal.com and the 6-digit code given in the Password field (no email is sent for this account).

To test scanning without a physical card, open the Scan tab and choose a card photo from Photos, or use Search.

登入不是必要的，不登入也能使用全部掃描與收藏功能。
```

## 7. 版本發布

建議選「手動發布此版本」，審核通過後自己決定上架時間。
