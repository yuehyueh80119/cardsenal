// Public web pages: / (product page), and /privacy (privacy policy) and /support, which the app
// stores link to. Images for / are in ../site, served at /site/<file> (see siteFile).
// Language: ?lang=zh|en, otherwise Accept-Language (see langOf); each page links to the other language.
// Keep the privacy policy in step with what the app and this server actually do.

import { readFile } from 'node:fs/promises';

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
      ? `<a href="/?lang=zh">Cardsenal</a> · <a href="/support?lang=zh">支援</a> · <a href="/privacy?lang=zh">隱私權政策</a> · <a href="${path}?lang=en">English</a>`
      : `<a href="/?lang=en">Cardsenal</a> · <a href="/support?lang=en">Support</a> · <a href="/privacy?lang=en">Privacy</a> · <a href="${path}?lang=zh">繁體中文</a>`;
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

// ---- product page (/) ------------------------------------------------------------------
// Copy follows the store listing (store.config.json); screenshots are the App Store images
// (store-assets/app-store-6.3) scaled to 600 px wide WebP in ../site.

/** Store pages once the app is live; until then the buttons say "coming soon". */
const STORE_URLS: { appStore?: string; googlePlay?: string } = {};

const SITE_DIR = new URL('../site/', import.meta.url);
const SITE_TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png' };

/** A file of the product page by its name in ../site, or undefined for anything else. */
export async function siteFile(name: string): Promise<{ body: Buffer; type: string } | undefined> {
  const m = /^[a-z0-9-]+(?:\.(?:zh|en))?\.(webp|png)$/.exec(name);
  if (!m) return undefined;
  try {
    return { body: await readFile(new URL(name, SITE_DIR)), type: SITE_TYPES[m[1]] };
  } catch {
    return undefined;
  }
}

const HOME: Record<
  Lang,
  {
    title: string;
    tagline: string;
    lead: string;
    soon: string;
    featuresTitle: string;
    features: [string, string][];
    /** screenshot file and its alt text (the images carry their own captions) */
    shots: [string, string][];
    promises: string[];
    note: string;
  }
> = {
  zh: {
    title: 'Cardsenal — Grand Archive 卡片掃描與收藏',
    tagline: 'Grand Archive 卡片掃描與收藏',
    lead: '拍一下就認出 Grand Archive 卡片，收藏值多少一眼就知道。',
    soon: '即將推出',
    featuresTitle: '功能',
    features: [
      ['拍一下，就認得', '用相機對準卡片，在手機上離線辨識卡名與版本，也可以從相簿選照片或直接搜尋卡名。'],
      ['收藏值多少，一眼就知道', '依 TCGplayer 市價自動估算整個收藏的價值，普卡、閃卡、特殊閃與簽卡分開計算。'],
      ['每張卡的完整資料', '卡圖、效果、元素、費用、等級與生命，以及每個版本的稀有度和市價。'],
      ['想要的卡，先記下來', '把想要的卡加進願望清單，設定想要的數量，算好全部買齊要花多少。'],
      ['全系列卡片隨你查', '依元素、類型篩選所有卡片，選好版本一鍵加入庫存或願望清單。'],
      ['資料在你手上', '不登入也能使用，資料只存在手機上。用 Email 登入後，庫存與願望清單會在裝置之間同步，也能把收藏匯出成 Excel 寄到信箱。'],
    ],
    shots: [
      ['scan', '掃描卡片'],
      ['inventory', '庫存與估計市值'],
      ['card', '卡片資料'],
      ['prices', '各版本市價'],
      ['wishlist', '願望清單'],
      ['database', '資料庫'],
    ],
    promises: ['免費，沒有廣告和內購', '不登入也能用', '照片只在手機上辨識，不會上傳'],
    note: '價格為 TCGplayer 市價（美元），僅供參考。',
  },
  en: {
    title: 'Cardsenal — Grand Archive card scanner',
    tagline: 'Grand Archive card scanner',
    lead: 'Snap a Grand Archive card to identify it, and see what your whole collection is worth at a glance.',
    soon: 'Coming soon',
    featuresTitle: 'Features',
    features: [
      ['Snap it, know it', 'Point your camera at a card and Cardsenal reads the card name and edition right on your phone, even offline. You can also pick a photo from your library or search by name.'],
      ['See what your collection is worth', 'Your whole collection is valued at TCGplayer market prices, with normal, foil, special foil and collector copies counted separately.'],
      ['Everything about every card', 'Card art, effects, element, cost, level and life, plus the rarity and market price of every edition.'],
      ['Keep track of the cards you want', 'Add cards to your wishlist with the number you want, and see what it costs to get them all.'],
      ['Look up any card', 'Filter every card by element and type, pick an edition and add it to your collection or wishlist in one tap.'],
      ['Your data, your choice', 'Use it without an account and everything stays on your phone. Sign in with your email to sync your collection and wishlist between devices, or email yourself your collection as an Excel file.'],
    ],
    shots: [
      ['scan', 'Scanning a card'],
      ['inventory', 'Collection and its value'],
      ['card', 'Card details'],
      ['prices', 'Prices of every edition'],
      ['wishlist', 'Wishlist'],
      ['database', 'Card database'],
    ],
    promises: ['Free, with no ads or in-app purchases', 'Works without an account', 'Photos are read on your phone and never uploaded'],
    note: 'Prices are TCGplayer market prices in US dollars, for reference only.',
  },
};

export function homeHtml(lang: Lang) {
  const h = HOME[lang];
  const other: Lang = lang === 'zh' ? 'en' : 'zh';
  const store = (name: string, url?: string) =>
    url
      ? `<a class="store" href="${url}"><b>${name}</b></a>`
      : `<span class="store soon" aria-disabled="true"><b>${name}</b><small>${h.soon}</small></span>`;
  const nav =
    lang === 'zh'
      ? `<a href="/support?lang=zh">支援</a> · <a href="/privacy?lang=zh">隱私權政策</a> · <a href="/?lang=en">English</a>`
      : `<a href="/support?lang=en">Support</a> · <a href="/privacy?lang=en">Privacy</a> · <a href="/?lang=zh">繁體中文</a>`;
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-Hant' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h.title}</title>
<meta name="description" content="${h.lead}">
<meta property="og:title" content="${h.title}">
<meta property="og:description" content="${h.lead}">
<meta name="theme-color" content="#0B0B0D">
<link rel="icon" href="/site/icon.png">
<link rel="apple-touch-icon" href="/site/icon.png">
<link rel="alternate" hreflang="${other === 'zh' ? 'zh-Hant' : 'en'}" href="/?lang=${other}">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0B0B0D; color: #E8E1D3; font: 16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Segoe UI", sans-serif; }
  a { color: #E2C27A; }
  .wrap { max-width: 1040px; margin: 0 auto; padding: 0 20px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 0; font-size: 14px; color: #8C8577; }
  .brand { display: flex; align-items: center; gap: 10px; color: #F3E7CC; font-weight: 700; font-size: 17px; text-decoration: none; }
  .brand img { width: 32px; height: 32px; border-radius: 8px; }
  .hero { text-align: center; padding: 48px 0 32px; background: radial-gradient(ellipse at top, rgba(226,194,122,0.14), rgba(11,11,13,0) 60%); }
  .hero img { width: 96px; height: 96px; border-radius: 22px; box-shadow: 0 8px 40px rgba(226,194,122,0.25); }
  h1 { color: #E2C27A; font-size: clamp(34px, 7vw, 56px); line-height: 1.15; margin: 20px 0 6px; letter-spacing: 0.5px; }
  .tagline { color: #F3E7CC; font-size: clamp(18px, 3.4vw, 22px); margin: 0; }
  .lead { color: #B9B1A2; max-width: 560px; margin: 14px auto 28px; }
  .stores { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
  .store { display: inline-flex; flex-direction: column; align-items: center; min-width: 168px; padding: 10px 20px; border-radius: 14px; border: 1px solid #4a4030; background: #16140f; text-decoration: none; color: #F3E7CC; line-height: 1.3; }
  .store.soon small { color: #8C8577; font-size: 12px; }
  .promises { display: flex; gap: 8px 20px; justify-content: center; flex-wrap: wrap; list-style: none; padding: 0; margin: 28px 0 0; color: #B9B1A2; font-size: 14px; }
  .promises li::before { content: "◆ "; color: #E2C27A; font-size: 11px; }
  .shots { display: flex; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 24px 20px 12px; margin: 0 -20px; }
  .shots figure { flex: 0 0 auto; width: min(240px, 62vw); margin: 0; scroll-snap-align: center; text-align: center; }
  .shots img { width: 100%; height: auto; aspect-ratio: 1206 / 2622; border-radius: 18px; border: 1px solid #2a261f; display: block; background: #16140f; }
  h2 { color: #F3E7CC; font-size: 24px; text-align: center; margin: 48px 0 20px; }
  .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; }
  .feature { border: 1px solid #2a261f; border-radius: 16px; padding: 18px 20px; background: linear-gradient(150deg, rgba(226,194,122,0.07), rgba(20,19,23,0) 70%); }
  .feature h3 { color: #E2C27A; font-size: 17px; margin: 0 0 6px; }
  .feature p { margin: 0; color: #C9C1B2; font-size: 15px; }
  footer { margin: 56px 0 0; border-top: 1px solid #2a261f; padding: 20px 0 48px; color: #8C8577; font-size: 13px; }
  footer p { margin: 6px 0; }
</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="/?lang=${lang}"><img src="/site/icon.png" alt="">Cardsenal</a><nav>${nav}</nav></header>
<section class="hero">
<img src="/site/icon.png" alt="Cardsenal">
<h1>Cardsenal</h1>
<p class="tagline">${h.tagline}</p>
<p class="lead">${h.lead}</p>
<div class="stores">${store('App Store', STORE_URLS.appStore)}${store('Google Play', STORE_URLS.googlePlay)}</div>
<ul class="promises">${h.promises.map((p) => `<li>${p}</li>`).join('')}</ul>
</section>
<div class="shots">
${h.shots.map(([file, alt]) => `<figure><img src="/site/${file}.${lang}.webp" alt="${alt}" width="600" height="1305" loading="lazy"></figure>`).join('\n')}
</div>
<h2>${h.featuresTitle}</h2>
<div class="features">
${h.features.map(([t, b]) => `<div class="feature"><h3>${t}</h3><p>${b}</p></div>`).join('\n')}
</div>
<footer>
<p>${h.note}</p>
<p>${FOOTER[lang]}</p>
<p>${nav} · <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
</footer>
</div>
</body>
</html>`;
}
