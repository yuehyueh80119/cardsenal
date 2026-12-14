// Public web pages: / (product page), /guide (features and how-to), and /privacy and /support,
// which the app stores link to. They share one header and footer (see layout). Images are in
// ../site, served at /site/<file> (see siteFile).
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

type PagePath = '/' | '/guide' | '/privacy' | '/support';

const BASE_CSS = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0B0B0D; color: #E8E1D3; font: 16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Segoe UI", sans-serif; }
  a { color: #E2C27A; }
  .wrap { max-width: 1040px; margin: 0 auto; padding: 0 20px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 0; font-size: 14px; color: #8C8577; }
  .brand { display: flex; align-items: center; gap: 10px; color: #F3E7CC; font-weight: 700; font-size: 17px; text-decoration: none; }
  .brand img { width: 32px; height: 32px; border-radius: 8px; }
  header nav { display: flex; gap: 16px; }
  header nav a { text-decoration: none; }
  header nav a[aria-current] { color: #F3E7CC; }
  .doc { max-width: 720px; margin: 0 auto; padding: 16px 0 0; }
  .doc h1 { color: #E2C27A; font-size: 28px; line-height: 1.3; margin: 0 0 16px; }
  .doc h2 { color: #F3E7CC; font-size: 19px; margin: 32px 0 8px; }
  .doc ul, .doc ol { padding-left: 22px; }
  .doc li { margin: 6px 0; }
  .muted { color: #8C8577; font-size: 14px; }
  footer { margin: 56px 0 0; border-top: 1px solid #2a261f; padding: 20px 0 48px; color: #8C8577; font-size: 13px; }
  footer p { margin: 6px 0; }
`;

/** Share previews need absolute image URLs; the site is served at cardsenal.com (cloudflare/). */
const SITE_ORIGIN = 'https://cardsenal.com';

/** The shell every page shares: header (product page, guide, language) and footer (support, privacy). */
function layout(o: { lang: Lang; path: PagePath; title: string; description?: string; css?: string; main: string; footerNote?: string }) {
  const { lang, path } = o;
  const other: Lang = lang === 'zh' ? 'en' : 'zh';
  const zh = lang === 'zh';
  const link = (to: PagePath, label: string) => `<a href="${to}?lang=${lang}"${to === path ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="${zh ? 'zh-Hant' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${o.title}</title>
${o.description ? `<meta name="description" content="${o.description}">\n<meta property="og:title" content="${o.title}">\n<meta property="og:description" content="${o.description}">\n<meta name="twitter:title" content="${o.title}">\n<meta name="twitter:description" content="${o.description}">\n` : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="Cardsenal">
<meta property="og:image" content="${SITE_ORIGIN}/site/og.${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE_ORIGIN}/site/og.${lang}.png">
<meta name="theme-color" content="#0B0B0D">
<link rel="icon" href="/site/icon.png">
<link rel="apple-touch-icon" href="/site/icon.png">
<link rel="alternate" hreflang="${other === 'zh' ? 'zh-Hant' : 'en'}" href="${path}?lang=${other}">
<style>${BASE_CSS}${o.css ?? ''}</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="/?lang=${lang}"><img src="/site/icon.png" alt="">Cardsenal</a><nav>${link('/guide', zh ? '功能與教學' : 'Guide')}<a href="${path}?lang=${other}" hreflang="${other === 'zh' ? 'zh-Hant' : 'en'}">${zh ? 'English' : '繁體中文'}</a></nav></header>
${o.main}
<footer>
${o.footerNote ? `<p>${o.footerNote}</p>\n` : ''}<p>${FOOTER[lang]}</p>
<p>${link('/support', zh ? '支援' : 'Support')} · ${link('/privacy', zh ? '隱私權政策' : 'Privacy policy')} · <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
</footer>
</div>
</body>
</html>`;
}

function render(path: '/privacy' | '/support', lang: Lang, page: { title: string; intro: string; sections: Section[] }) {
  const updated = lang === 'zh' ? `最後更新：${UPDATED.zh}` : `Last updated: ${UPDATED.en}`;
  const main = `<main class="doc">
<h1>${page.title}</h1>
${page.intro}
${page.sections.map((s) => `<h2>${s.h}</h2>\n${s.body}`).join('\n')}
</main>`;
  return layout({ lang, path, title: page.title, main, footerNote: updated });
}

export const privacyHtml = (lang: Lang) => render('/privacy', lang, PRIVACY[lang]);
export const supportHtml = (lang: Lang) => render('/support', lang, SUPPORT[lang]);

// ---- images ------------------------------------------------------------------------------

const SITE_DIR = new URL('../site/', import.meta.url);
const SITE_TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml' };

/** A page image by its name in ../site, or undefined for anything else. */
export async function siteFile(name: string): Promise<{ body: Buffer; type: string } | undefined> {
  const m = /^[a-z0-9-]+(?:\.(?:zh|en))?\.(webp|png|svg)$/.exec(name);
  if (!m) return undefined;
  try {
    return { body: await readFile(new URL(name, SITE_DIR)), type: SITE_TYPES[m[1]] };
  } catch {
    return undefined;
  }
}

// ---- product page (/) ------------------------------------------------------------------
// Copy follows the store listing (store.config.json); screenshots are the App Store images
// (store-assets/app-store-6.3) scaled to 600 px wide WebP in ../site.

/** Download links; a missing one shows a "coming soon" button. */
const STORE_URLS: { appStore?: string; android?: string } = {
  appStore: 'https://apps.apple.com/app/id6843043744',
  // Until the app is on Google Play: the production APK built on EAS (build 0cc93d6e,
  // 1.0.0 versionCode 2). EAS artifact links expire 30 days after the build (2027-01-08).
  android: 'https://expo.dev/artifacts/eas/gsujMQNXs8c4AfNVA6v8v5jkkyQsM3yEcnzi8043nEg.apk',
};

const HOME: Record<
  Lang,
  {
    title: string;
    tagline: string;
    lead: string;
    soon: string;
    apk: string;
    badgeAlt: string;
    /** the dialog shown before the APK download: title, why the warnings appear, steps, reassurance, buttons */
    apkDialog: { title: string; why: string; steps: string[]; safe: string; download: string; cancel: string };
    credits: string;
    featuresTitle: string;
    guideLink: string;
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
    apk: '下載 APK',
    badgeAlt: '在 App Store 下載',
    apkDialog: {
      title: '安裝 Android 版',
      why: 'Cardsenal 還沒上架 Google Play，所以這裡直接提供安裝檔（APK）。下載和安裝時手機會跳出安全提示，這是 Android 對所有商店以外的 App 都會顯示的標準提醒，不代表檔案有問題。',
      steps: [
        '下載時如果出現「這類檔案可能會損害裝置」，點「仍要下載」。',
        '打開下載好的檔案。第一次安裝時，依提示允許瀏覽器「安裝不明應用程式」。',
        '如果 Play 安全防護顯示「無法辨識的應用程式」，點「仍要安裝」。',
      ],
      safe: '這個安裝檔和 iOS 版是同一份程式，在 Expo 的雲端建置服務打包並簽章。Cardsenal 沒有廣告、不追蹤你，照片只在手機上辨識。',
      download: '下載 APK',
      cancel: '取消',
    },
    credits:
      'Apple 及 Apple 標誌是 Apple Inc. 在美國及其他國家和地區註冊的商標。App Store 是 Apple Inc. 的服務標章。Android 機器人圖示複製或修改自 Google 建立及分享的作品，依 Creative Commons 3.0 姓名標示授權條款使用。',
    featuresTitle: '功能',
    guideLink: '看完整的功能介紹與使用教學 ›',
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
    apk: 'Download APK',
    badgeAlt: 'Download on the App Store',
    apkDialog: {
      title: 'Install on Android',
      why: 'Cardsenal is not on Google Play yet, so the installer (APK) is offered here. Your phone will show security prompts while downloading and installing. Android shows these for every app from outside the store; they do not mean anything is wrong with the file.',
      steps: [
        'If the download says “This type of file can harm your device”, tap “Download anyway”.',
        'Open the downloaded file. The first time, allow your browser to “Install unknown apps” when asked.',
        'If Play Protect says the app is unrecognized, tap “Install anyway”.',
      ],
      safe: 'This installer is the same app as the iOS version, built and signed on Expo’s cloud build service. Cardsenal has no ads, does not track you, and reads photos on your phone.',
      download: 'Download APK',
      cancel: 'Cancel',
    },
    credits:
      'Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries and regions. App Store is a service mark of Apple Inc. The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.',
    featuresTitle: 'Features',
    guideLink: 'Read the full guide ›',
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

/**
 * Shown when the Android button is tapped, before the APK downloads: explains the security
 * prompts Android shows for apps from outside Google Play. Without JavaScript the button is a
 * plain download link.
 */
function apkDialog(d: (typeof HOME)[Lang]['apkDialog'], url: string) {
  return `
<dialog class="apk" id="apk-dialog" aria-labelledby="apk-title">
<h2 id="apk-title">${d.title}</h2>
<p>${d.why}</p>
<ol>${d.steps.map((step) => `<li>${step}</li>`).join('')}</ol>
<p class="safe">${d.safe}</p>
<div class="actions"><button type="button" id="apk-cancel">${d.cancel}</button><a href="${url}" id="apk-download">${d.download}</a></div>
</dialog>
<script>
(() => {
  const dialog = document.getElementById('apk-dialog');
  if (!dialog.showModal) return;
  document.getElementById('android').addEventListener('click', (e) => { e.preventDefault(); dialog.showModal(); });
  document.getElementById('apk-cancel').addEventListener('click', () => dialog.close());
  document.getElementById('apk-download').addEventListener('click', () => dialog.close());
  // a tap on the backdrop (outside the box) closes it
  dialog.addEventListener('click', (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
})();
</script>`;
}

/** The Android robot head (Material "android" icon), in Android green. */
const ANDROID_ROBOT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#3DDC84" d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24c-2.86-1.21-6.08-1.21-8.94 0L5.65 5.67c-.19-.29-.58-.38-.87-.2-.28.18-.37.54-.22.83L6.4 9.48C3.3 11.25 1.28 14.44 1 18h22c-.28-3.56-2.3-6.75-5.4-8.52zM7 15.25c-.69 0-1.25-.56-1.25-1.25S6.31 12.75 7 12.75s1.25.56 1.25 1.25-.56 1.25-1.25 1.25zm10 0c-.69 0-1.25-.56-1.25-1.25s.56-1.25 1.25-1.25 1.25.56 1.25 1.25-.56 1.25-1.25 1.25z"/></svg>`;

const HOME_CSS = `
  .hero { text-align: center; padding: 48px 0 32px; background: radial-gradient(ellipse at top, rgba(226,194,122,0.14), rgba(11,11,13,0) 60%); }
  .hero > img { width: 96px; height: 96px; border-radius: 22px; box-shadow: 0 8px 40px rgba(226,194,122,0.25); }
  h1 { color: #E2C27A; font-size: clamp(34px, 7vw, 56px); line-height: 1.15; margin: 20px 0 6px; letter-spacing: 0.5px; }
  .tagline { color: #F3E7CC; font-size: clamp(18px, 3.4vw, 22px); margin: 0; }
  .lead { color: #B9B1A2; max-width: 560px; margin: 14px auto 28px; }
  .stores { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
  .store { display: inline-flex; flex-direction: column; align-items: center; min-width: 168px; padding: 10px 20px; border-radius: 14px; border: 1px solid #4a4030; background: #16140f; text-decoration: none; color: #F3E7CC; line-height: 1.3; }
  .stores { align-items: center; gap: 14px; } /* badge clear space: 1/4 of its height */
  .badge img { display: block; height: 52px; width: auto; }
  .store.android { flex-direction: row; gap: 10px; min-width: 0; height: 52px; padding: 0 18px; border-radius: 10px; border-color: #A6A6A6; background: #000; }
  .store.android svg { width: 28px; height: 28px; flex: none; }
  .store.android span { display: flex; flex-direction: column; align-items: flex-start; }
  .store small { color: #B9B1A2; font-size: 12px; }
  dialog.apk { max-width: min(440px, calc(100vw - 32px)); padding: 24px 22px 20px; border: 1px solid #4a4030; border-radius: 18px; background: #141317; color: #E8E1D3; text-align: left; }
  dialog.apk::backdrop { background: rgba(0,0,0,0.7); }
  dialog.apk h2 { margin: 0 0 10px; font-size: 20px; text-align: left; color: #E2C27A; }
  dialog.apk p, dialog.apk ol { margin: 0 0 12px; font-size: 15px; color: #C9C1B2; }
  dialog.apk ol { padding-left: 20px; }
  dialog.apk li { margin: 6px 0; }
  dialog.apk .safe { color: #8C8577; font-size: 13px; }
  dialog.apk .actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 16px; }
  dialog.apk .actions a, dialog.apk .actions button { font: inherit; font-weight: 700; padding: 10px 18px; border-radius: 10px; cursor: pointer; text-decoration: none; }
  dialog.apk .actions a { background: #E2C27A; color: #0B0B0D; }
  dialog.apk .actions button { background: none; border: 1px solid #4a4030; color: #E8E1D3; }
  .store.soon small { color: #8C8577; }
  .promises { display: flex; gap: 8px 20px; justify-content: center; flex-wrap: wrap; list-style: none; padding: 0; margin: 28px 0 0; color: #B9B1A2; font-size: 14px; }
  .promises li::before { content: "◆ "; color: #E2C27A; font-size: 11px; }
  .shots { display: flex; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 24px 20px 12px; margin: 0 -20px; }
  .shots figure { flex: 0 0 auto; width: min(240px, 62vw); margin: 0; scroll-snap-align: center; }
  .shots img { width: 100%; height: auto; aspect-ratio: 1206 / 2622; border-radius: 18px; border: 1px solid #2a261f; display: block; background: #16140f; }
  h2 { color: #F3E7CC; font-size: 24px; text-align: center; margin: 48px 0 20px; }
  .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; }
  .feature { border: 1px solid #2a261f; border-radius: 16px; padding: 18px 20px; background: linear-gradient(150deg, rgba(226,194,122,0.07), rgba(20,19,23,0) 70%); }
  .feature h3 { color: #E2C27A; font-size: 17px; margin: 0 0 6px; }
  .feature p { margin: 0; color: #C9C1B2; font-size: 15px; }
  .more { text-align: center; margin: 24px 0 0; }
`;

export function homeHtml(lang: Lang) {
  const h = HOME[lang];
  const store = (name: string) => `<span class="store soon" aria-disabled="true"><b>${name}</b><small>${h.soon}</small></span>`;
  // App Store: Apple's official badge (site/app-store-badge.*.svg); Apple's marketing rules
  // allow no other Apple logo. Android: the robot (CC BY 3.0, credited in the footer).
  const appStore = STORE_URLS.appStore
    ? `<a class="badge" href="${STORE_URLS.appStore}"><img src="/site/app-store-badge.${lang}.svg" alt="${h.badgeAlt}" width="${lang === 'zh' ? 142 : 156}" height="52"></a>`
    : store('App Store');
  const android = STORE_URLS.android
    ? `<a class="store android" id="android" href="${STORE_URLS.android}">${ANDROID_ROBOT}<span><small>${h.apk}</small><b>Android</b></span></a>`
    : store('Android');
  const main = `<section class="hero">
<img src="/site/icon.png" alt="Cardsenal">
<h1>Cardsenal</h1>
<p class="tagline">${h.tagline}</p>
<p class="lead">${h.lead}</p>
<div class="stores">${appStore}${android}</div>${STORE_URLS.android ? apkDialog(h.apkDialog, STORE_URLS.android) : ''}
<ul class="promises">${h.promises.map((p) => `<li>${p}</li>`).join('')}</ul>
</section>
<div class="shots">
${h.shots.map(([file, alt]) => `<figure><img src="/site/${file}.${lang}.webp" alt="${alt}" width="600" height="1305" loading="lazy"></figure>`).join('\n')}
</div>
<h2>${h.featuresTitle}</h2>
<div class="features">
${h.features.map(([t, b]) => `<div class="feature"><h3>${t}</h3><p>${b}</p></div>`).join('\n')}
</div>
<p class="more"><a href="/guide?lang=${lang}">${h.guideLink}</a></p>`;
  return layout({ lang, path: '/', title: h.title, description: h.lead, css: HOME_CSS, main, footerNote: `${h.note}</p>\n<p>${h.credits}` });
}

// ---- features and how-to (/guide) -----------------------------------------------------------
// Written from the app's own button labels (src/app); keep them in step when the app changes.
// Screenshots: the simulator screens in store-assets/screens (420 px WebP, "guide-*"), and the
// App Store scan image, since the plain scan screen has no card in it.

type GuideSection = { id: string; title: string; intro: string; steps: string[]; tips?: string[]; image?: string };

const GUIDE: Record<Lang, { title: string; lead: string; contents: string; howTo: string; tipsTitle: string; sections: GuideSection[]; help: string }> = {
  zh: {
    title: '功能介紹與使用教學 — Cardsenal',
    lead: 'Cardsenal 是 Grand Archive 集換式卡牌的掃描與收藏管理工具。下面依照 App 下方的分頁，介紹每個功能能做什麼、怎麼用。',
    contents: '目錄',
    howTo: '怎麼用',
    tipsTitle: '小技巧',
    sections: [
      {
        id: 'scan',
        title: '掃描卡片',
        intro: '用相機拍一下，就能認出卡名，還會讀卡片底部的系列和編號，找出是哪個版本。辨識在手機上完成，照片不會上傳，沒有網路也能用。',
        steps: [
          '點下方的「掃描」分頁。第一次使用時，請允許 Cardsenal 使用相機。',
          '把整張卡放進框內。「自動」開啟時（顯示 ● 自動），對準後會自動辨識，不用按快門。',
          '想自己按快門的話，點「自動」把它關掉，畫面下方就會出現快門按鈕。',
          '認出卡片後會跳出版本清單。讀到底部編號時，只會顯示那個版本；不對的話，點「不是這個版本？」看其他版本。',
          '點「＋ 普卡」或「＋ 閃卡」（依版本而定）就會加入庫存，上面也會看到你已經有幾張。',
        ],
        tips: [
          '避免反光和陰影，卡名要清楚。套著卡套時，稍微傾斜一點可以減少反光。',
          '光線不夠時，點「補光」打開手電筒。',
          '認不出來時，可以點「相簿」選一張卡片照片，或改用搜尋找卡名。',
          '活動促銷卡如果還沒收錄在官方資料庫，會提示「掃描到 CPR 版本」之類的訊息，可以先選其他版本，等資料更新再加。',
        ],
        image: 'scan',
      },
      {
        id: 'card',
        title: '卡片資料與市價',
        intro: '每張卡的卡圖、效果、元素、費用、等級、生命等能力值，以及每個版本的稀有度、繪師和 TCGplayer 市價。普卡和閃卡的價格分開列出。',
        steps: [
          '在掃描結果點「卡片資料 ›」，或在庫存、願望清單、資料庫裡點卡片，就會打開卡片資料頁。',
          '在「選擇版本」切換版本，可以看到這個版本的市價和你已經有幾張。',
          '點「＋ 加入庫存」把這個版本加進庫存；點 ♡ 把它加進願望清單。',
          '想看更多交易資訊，點「在 TCGplayer 查看 ›」。',
        ],
        image: 'guide-prices',
      },
      {
        id: 'inventory',
        title: '庫存與估計市值',
        intro: '你擁有的所有卡片都在「庫存」分頁，最上面是依 TCGplayer 市價估算的整個收藏價值。普卡、閃卡、特殊閃和簽卡分開計算數量與價值。',
        steps: [
          '用上方的分頁切換普卡、閃卡、特殊閃、簽卡。',
          '用每張卡右邊的「－」「＋」調整數量；減到 0 時會詢問是否移除。',
          '在「搜尋卡名」輸入名字，快速找到某張卡。',
          '登入後可以點「寄 Excel 到信箱」，把庫存和願望清單整理成 Excel 檔寄給自己。',
        ],
        image: 'guide-inventory',
      },
      {
        id: 'wishlist',
        title: '願望清單',
        intro: '把還沒有、但想要的卡記下來，設定想要的數量。上方會算出全部買齊大約要花多少；已經收齊的卡會標示「已收滿」。',
        steps: [
          '在卡片資料頁或資料庫裡點 ♡，選好版本和數量加入願望清單。',
          '在「願望清單」分頁調整想要的數量，也會看到每張卡你已經有幾張。',
          '不想要了，可以把卡片移出願望清單。',
        ],
        image: 'guide-wishlist',
      },
      {
        id: 'database',
        title: '資料庫',
        intro: '所有 Grand Archive 卡片都在這裡，不用掃描也能直接加入庫存或願望清單。',
        steps: [
          '點「資料庫」分頁，用「全部元素」「全部類型」篩選，或在搜尋框輸入英文卡名。',
          '點「＋ 庫存」選好版本，就能直接加入庫存；點 ♡ 加入願望清單。',
          '每張卡會顯示你已經有幾張（庫存）和想要幾張（想要）。',
        ],
        image: 'guide-database',
      },
      {
        id: 'account',
        title: '帳號、同步與匯出',
        intro: '不登入也能使用全部的掃描和收藏功能，資料只存在你的手機上。用 Email 登入後，庫存和願望清單會在你的裝置之間同步。',
        steps: [
          '到「設定」分頁點「登入 / 註冊」，輸入 Email，點「寄送驗證碼」。',
          '到信箱收 6 位數驗證碼，輸入後就完成登入。第一次登入就是註冊，不需要密碼。',
          '如果手機上已經有資料，會詢問要「合併到帳號」還是「只用帳號的資料」。',
          '在「設定 → 帳號」可以看到同步狀態、修改暱稱、登出。',
          '想刪除帳號時，到「設定 → 帳號 → 刪除帳號」。伺服器上的帳號和資料會立即刪除。',
        ],
      },
    ],
    help: '還有問題嗎？請看<a href="/support?lang=zh">支援頁</a>，或寫信給我們。',
  },
  en: {
    title: 'Features and how-to — Cardsenal',
    lead: 'Cardsenal is a card scanner and collection manager for the Grand Archive trading card game. Here is what each tab of the app does and how to use it.',
    contents: 'Contents',
    howTo: 'How to',
    tipsTitle: 'Tips',
    sections: [
      {
        id: 'scan',
        title: 'Scanning cards',
        intro: 'Point the camera at a card and Cardsenal reads its name, plus the set and number in the footer to find the exact edition. Recognition runs on your phone: photos are never uploaded, and it works offline.',
        steps: [
          'Open the Scan tab. The first time, allow Cardsenal to use the camera.',
          'Fit the whole card in the frame. With auto scan on (● Auto), the card is read as soon as it is in view, with no shutter needed.',
          'To take the photo yourself, tap Auto to turn it off and the shutter button appears.',
          'Once the card is recognized, its editions appear. If the footer was read, only that edition is shown; if it is wrong, tap “Not this edition?” to see the others.',
          'Tap “+ Normal” or “+ Foil” (depending on the edition) to add it to your collection. You also see how many you already own.',
        ],
        tips: [
          'Avoid glare and shadows and keep the card name readable. With a sleeved card, tilting it slightly cuts the glare.',
          'In low light, tap Light to turn on the flashlight.',
          'If a card isn’t recognized, tap Photos to pick a card photo, or search for it by name.',
          'Event promos that the official database doesn’t list yet are flagged, for example “Scanned a CPR print”. Pick another edition for now, or add it once the data is updated.',
        ],
        image: 'scan',
      },
      {
        id: 'card',
        title: 'Card details and prices',
        intro: 'Each card’s art, effect, element, cost, level, life and other stats, plus the rarity, illustrator and TCGplayer market price of every edition, with normal and foil prices listed separately.',
        steps: [
          'Tap “Card details ›” on a scan result, or tap a card in your collection, wishlist or the database.',
          'Switch editions under “Choose edition” to see that edition’s price and how many you own.',
          'Tap “+ Collection” to add the edition to your collection, or ♡ to add it to your wishlist.',
          'Tap “View on TCGplayer ›” for more market details.',
        ],
        image: 'guide-prices',
      },
      {
        id: 'inventory',
        title: 'Collection and its value',
        intro: 'Every card you own is in the Collection tab, with the whole collection valued at TCGplayer market prices at the top. Normal, foil, special foil and collector copies are counted and valued separately.',
        steps: [
          'Switch between normal, foil, special foil and collector with the tabs at the top.',
          'Use − and + next to a card to change the quantity. At 0 you are asked whether to remove it.',
          'Type in “Search card name” to find a card quickly.',
          'When signed in, tap “Email as Excel” to send yourself your collection and wishlist as an Excel file.',
        ],
        image: 'guide-inventory',
      },
      {
        id: 'wishlist',
        title: 'Wishlist',
        intro: 'Keep track of the cards you want and how many. The total shows roughly what it costs to get them all, and cards you have enough of are marked Complete.',
        steps: [
          'Tap ♡ on a card’s page or in the database, pick an edition and quantity, and add it.',
          'In the Wishlist tab, change how many you want and see how many you already own.',
          'Remove a card from the wishlist when you no longer want it.',
        ],
        image: 'guide-wishlist',
      },
      {
        id: 'database',
        title: 'Card database',
        intro: 'Every Grand Archive card is here, so you can add cards to your collection or wishlist without scanning.',
        steps: [
          'Open the Database tab and filter with “All elements” and “All types”, or search by card name.',
          'Tap “+ Collection” and pick an edition to add it; tap ♡ to add it to your wishlist.',
          'Each card shows how many you own and how many you want.',
        ],
        image: 'guide-database',
      },
      {
        id: 'account',
        title: 'Account, sync and export',
        intro: 'Every scanning and collection feature works without an account, and your data stays on your phone. Sign in with your email to sync your collection and wishlist between your devices.',
        steps: [
          'In Settings, tap “Sign in / Sign up”, enter your email and tap to send a code.',
          'Enter the 6-digit code from your inbox. Signing in the first time creates your account; there is no password.',
          'If your phone already has cards, you are asked whether to merge them into your account or use the account’s data only.',
          'Settings → Account shows the sync status and lets you change your display name or sign out.',
          'To delete your account, go to Settings → Account → Delete account. Your account and its data are removed from the server right away.',
        ],
      },
    ],
    help: 'Still have questions? See the <a href="/support?lang=en">support page</a> or email us.',
  },
};

const GUIDE_CSS = `
  .toc { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; padding: 0; margin: 16px 0 8px; }
  .toc a { display: inline-block; padding: 4px 12px; border: 1px solid #2a261f; border-radius: 999px; text-decoration: none; font-size: 14px; }
  .topic { display: grid; grid-template-columns: 1fr; gap: 20px; border-top: 1px solid #2a261f; padding: 28px 0 8px; margin-top: 28px; scroll-margin-top: 16px; }
  .topic h2 { margin: 0 0 8px; }
  .topic h3 { color: #E2C27A; font-size: 15px; margin: 16px 0 4px; }
  .topic figure { margin: 0; }
  .topic img { width: 100%; max-width: 260px; height: auto; border-radius: 18px; border: 1px solid #2a261f; display: block; margin: 0 auto; background: #16140f; }
  @media (min-width: 760px) { .topic.with-image { grid-template-columns: 1fr 240px; align-items: start; } .doc.guide { max-width: 860px; } }
`;

export function guideHtml(lang: Lang) {
  const g = GUIDE[lang];
  const main = `<main class="doc guide">
<h1>${lang === 'zh' ? '功能介紹與使用教學' : 'Features and how-to'}</h1>
<p>${g.lead}</p>
<nav aria-label="${g.contents}"><ul class="toc">${g.sections.map((s) => `<li><a href="#${s.id}">${s.title}</a></li>`).join('')}</ul></nav>
${g.sections
  .map(
    (s) => `<section class="topic${s.image ? ' with-image' : ''}" id="${s.id}">
<div>
<h2>${s.title}</h2>
<p>${s.intro}</p>
<h3>${g.howTo}</h3>
<ol>${s.steps.map((step) => `<li>${step}</li>`).join('')}</ol>
${s.tips ? `<h3>${g.tipsTitle}</h3>\n<ul>${s.tips.map((tip) => `<li>${tip}</li>`).join('')}</ul>` : ''}
</div>
${s.image ? `<figure><img src="/site/${s.image}.${lang}.webp" alt="${s.title}" loading="lazy"></figure>` : ''}
</section>`,
  )
  .join('\n')}
<p class="muted">${g.help}</p>
</main>`;
  return layout({ lang, path: '/guide', title: g.title, description: g.lead, css: GUIDE_CSS, main });
}
