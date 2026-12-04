// Public web pages the app stores link to: /privacy (privacy policy) and /support.
// Language: ?lang=zh|en, otherwise Accept-Language (see langOf); each page links to the other language.
// Keep the privacy policy in step with what the app and this server actually do.

import type { Lang } from './i18n.ts';

export const CONTACT_EMAIL = 'yueh80119@gmail.com';
const UPDATED = { zh: '2026 年 12 月 5 日', en: 'December 5, 2026' };

export function pageLang(query: URLSearchParams, fallback: Lang): Lang {
  const q = query.get('lang')?.toLowerCase();
  return q === 'en' ? 'en' : q === 'zh' ? 'zh' : fallback;
}

type Section = { h: string; body: string };

const mail = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;

const PRIVACY: Record<Lang, { title: string; intro: string; sections: Section[] }> = {
  zh: {
    title: 'Cardsenal 隱私權政策',
    intro: `<p>Cardsenal 是 Grand Archive 卡片的掃描與收藏管理 App。這份政策說明 App 和它的伺服器會處理哪些資料、怎麼使用，以及你可以怎麼刪除。</p>`,
    sections: [
      {
        h: '不登入也能使用',
        body: `<p>不登入時，你的庫存、願望清單和設定只存在你的手機上，不會上傳。App 會向我們的伺服器下載卡片資料和卡圖，這些請求不包含你的個人資料。</p>`,
      },
      {
        h: '相機與相簿',
        body: `<p>掃描卡片時，照片只在你的手機上辨識卡名，不會上傳或保存在伺服器上。App 只讀取你在相簿中選取的那張照片。</p>`,
      },
      {
        h: '登入後我們保存的資料',
        body: `<ul>
<li><b>Email</b>：用來寄送登入驗證碼，以及你要求寄出的 Excel 收藏檔。</li>
<li><b>顯示名稱</b>：你在帳號頁設定的名稱。</li>
<li><b>庫存與願望清單</b>：卡片、版本、數量等，用來在你的裝置之間同步。</li>
<li><b>登入紀錄</b>：驗證碼和登入憑證只保存雜湊值；登入憑證 180 天後失效。</li>
</ul>
<p>App 會告訴伺服器你使用的語言（繁體中文或英文），讓錯誤訊息和 Email 使用相同語言。</p>`,
      },
      {
        h: '我們不做的事',
        body: `<p>Cardsenal 沒有廣告，不追蹤你在其他 App 或網站的活動，不使用分析或行銷工具，也不出售或出租你的資料。</p>`,
      },
      {
        h: '服務供應商',
        body: `<ul>
<li><b>Google Cloud</b>（台灣區域）：執行伺服器和資料庫。伺服器的請求紀錄會包含 IP 位址，用於防止濫用和排除問題，依 Google Cloud 的設定保存一段時間後刪除。</li>
<li><b>Resend</b>：寄送登入驗證碼和 Excel 收藏檔的 Email。</li>
<li><b>Expo</b>：App 啟動時會向 Expo 的更新伺服器檢查是否有新版本，請求包含 App 版本和平台等技術資訊。</li>
<li><b>Grand Archive 官方資料庫</b>：我們的伺服器從這裡取得卡片資料和卡圖，不會傳送你的資料給它。</li>
</ul>
<p>App 顯示的 TCGplayer 市價是打包在 App 裡的資料，查看價格不會連到 TCGplayer。</p>`,
      },
      {
        h: '刪除帳號與資料',
        body: `<p>在 App 的「設定 → 帳號 → 刪除帳號」可以隨時刪除帳號，伺服器上的 Email、顯示名稱、庫存與願望清單會立即刪除。手機上的資料可以在刪除 App 時一併移除。你也可以寫信到 ${mail} 要求刪除。</p>`,
      },
      {
        h: '兒童',
        body: `<p>Cardsenal 不是為 13 歲以下兒童設計，我們不會在知情的情況下收集兒童的個人資料。</p>`,
      },
      {
        h: '政策變更與聯絡方式',
        body: `<p>政策有變更時會更新這個頁面和下方的更新日期。有任何問題請寫信到 ${mail}。</p>`,
      },
    ],
  },
  en: {
    title: 'Cardsenal Privacy Policy',
    intro: `<p>Cardsenal is a card scanner and collection manager for Grand Archive. This policy explains what data the app and its server handle, how it is used, and how you can delete it.</p>`,
    sections: [
      {
        h: 'Using the app without an account',
        body: `<p>Without signing in, your collection, wishlist and settings stay on your phone and are never uploaded. The app downloads card data and card images from our server; these requests carry no personal information.</p>`,
      },
      {
        h: 'Camera and photos',
        body: `<p>When you scan a card, the photo is read on your phone to find the card name. It is never uploaded or stored on our server. The app only reads the photo you pick from your library.</p>`,
      },
      {
        h: 'What we keep when you sign in',
        body: `<ul>
<li><b>Email address</b>: to send sign-in codes and the Excel file of your collection when you ask for it.</li>
<li><b>Display name</b>: the name you set on the account page.</li>
<li><b>Collection and wishlist</b>: cards, editions and quantities, to sync them between your devices.</li>
<li><b>Sign-in records</b>: only hashes of sign-in codes and session tokens are stored; sessions expire after 180 days.</li>
</ul>
<p>The app tells the server which language you use (Traditional Chinese or English) so error messages and emails match.</p>`,
      },
      {
        h: 'What we don’t do',
        body: `<p>Cardsenal has no ads, does not track you across other apps or websites, uses no analytics or marketing tools, and never sells or rents your data.</p>`,
      },
      {
        h: 'Service providers',
        body: `<ul>
<li><b>Google Cloud</b> (Taiwan region): runs the server and database. Server request logs include IP addresses, used to prevent abuse and fix problems, and are deleted after the period set in Google Cloud.</li>
<li><b>Resend</b>: sends the sign-in code and collection export emails.</li>
<li><b>Expo</b>: when the app starts it checks Expo’s update server for a new version; the request includes technical details such as the app version and platform.</li>
<li><b>The official Grand Archive database</b>: our server gets card data and images from it and sends none of your data there.</li>
</ul>
<p>TCGplayer market prices are bundled with the app; looking at prices does not contact TCGplayer.</p>`,
      },
      {
        h: 'Deleting your account and data',
        body: `<p>You can delete your account at any time in the app under Settings → Account → Delete account. Your email, display name, collection and wishlist are removed from the server right away. Data on your phone is removed when you delete the app. You can also email ${mail} to ask us to delete it.</p>`,
      },
      {
        h: 'Children',
        body: `<p>Cardsenal is not directed at children under 13, and we do not knowingly collect personal information from them.</p>`,
      },
      {
        h: 'Changes and contact',
        body: `<p>If this policy changes, we will update this page and the date below. For any questions, email ${mail}.</p>`,
      },
    ],
  },
};

const SUPPORT: Record<Lang, { title: string; intro: string; sections: Section[] }> = {
  zh: {
    title: 'Cardsenal 支援',
    intro: `<p>使用上有問題、發現錯誤或有功能建議，請寫信到 ${mail}，我們會盡快回覆。來信時附上手機型號和問題的截圖會更好處理。</p>`,
    sections: [
      {
        h: '掃描認不出卡片',
        body: `<p>把整張卡放進框內，避免反光和陰影，讓卡名清楚可見。也可以在掃描頁選「從相簿選取」或「手動搜尋」。</p>`,
      },
      {
        h: '價格從哪裡來？',
        body: `<p>價格是 TCGplayer 的市價（美元），普卡和閃卡分開計算，會隨 App 更新而更新，僅供參考。</p>`,
      },
      {
        h: '換手機或多台裝置',
        body: `<p>在「設定 → 帳號」用 Email 登入，庫存和願望清單就會在你的裝置之間同步。不登入時資料只存在這支手機上。</p>`,
      },
      {
        h: '刪除帳號',
        body: `<p>在「設定 → 帳號 → 刪除帳號」可以刪除帳號和雲端上的資料。詳情見<a href="/privacy?lang=zh">隱私權政策</a>。</p>`,
      },
    ],
  },
  en: {
    title: 'Cardsenal Support',
    intro: `<p>For help, bug reports or feature ideas, email ${mail} and we’ll get back to you soon. Including your phone model and a screenshot helps.</p>`,
    sections: [
      {
        h: 'A card isn’t recognized',
        body: `<p>Fit the whole card in the frame, avoid glare and shadows, and keep the card name readable. You can also choose a photo from your library or search by name on the Scan screen.</p>`,
      },
      {
        h: 'Where do prices come from?',
        body: `<p>Prices are TCGplayer market prices in US dollars, separate for normal and foil copies. They are updated with app updates and are for reference only.</p>`,
      },
      {
        h: 'New phone or more than one device',
        body: `<p>Sign in with your email under Settings → Account and your collection and wishlist sync between your devices. Without an account, data stays on that phone only.</p>`,
      },
      {
        h: 'Deleting your account',
        body: `<p>Go to Settings → Account → Delete account to delete your account and its cloud data. See the <a href="/privacy?lang=en">privacy policy</a> for details.</p>`,
      },
    ],
  },
};

const FOOTER: Record<Lang, string> = {
  zh: 'Cardsenal 與 Weebs of the Shore、Grand Archive 及 TCGplayer 無關，卡片名稱與圖片的權利屬於其所有者。',
  en: 'Cardsenal is not affiliated with Weebs of the Shore, Grand Archive or TCGplayer. Card names and images belong to their owners.',
};

function render(path: '/privacy' | '/support', lang: Lang, page: { title: string; intro: string; sections: Section[] }) {
  const other: Lang = lang === 'zh' ? 'en' : 'zh';
  const updated = lang === 'zh' ? `最後更新：${UPDATED.zh}` : `Last updated: ${UPDATED.en}`;
  const nav =
    lang === 'zh'
      ? `<a href="/support?lang=zh">支援</a> · <a href="/privacy?lang=zh">隱私權政策</a> · <a href="${path}?lang=en">English</a>`
      : `<a href="/support?lang=en">Support</a> · <a href="/privacy?lang=en">Privacy</a> · <a href="${path}?lang=zh">繁體中文</a>`;
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-Hant' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<link rel="alternate" hreflang="${other === 'zh' ? 'zh-Hant' : 'en'}" href="${path}?lang=${other}">
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #0B0B0D; color: #E8E1D3; font: 16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Segoe UI", sans-serif; }
  main { max-width: 720px; margin: 0 auto; padding: 32px 20px 64px; }
  nav { font-size: 14px; color: #8C8577; margin-bottom: 24px; }
  h1 { color: #E2C27A; font-size: 28px; line-height: 1.3; margin: 0 0 16px; }
  h2 { color: #F3E7CC; font-size: 19px; margin: 32px 0 8px; }
  a { color: #E2C27A; }
  ul { padding-left: 22px; }
  li { margin: 6px 0; }
  .muted { color: #8C8577; font-size: 14px; }
  footer { margin-top: 48px; border-top: 1px solid #2a261f; padding-top: 16px; }
</style>
</head>
<body><main>
<nav>${nav}</nav>
<h1>${page.title}</h1>
${page.intro}
${page.sections.map((s) => `<h2>${s.h}</h2>\n${s.body}`).join('\n')}
<footer><p class="muted">${updated}</p><p class="muted">${FOOTER[lang]}</p></footer>
</main></body>
</html>`;
}

export const privacyHtml = (lang: Lang) => render('/privacy', lang, PRIVACY[lang]);
export const supportHtml = (lang: Lang) => render('/support', lang, SUPPORT[lang]);
