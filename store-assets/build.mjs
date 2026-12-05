#!/usr/bin/env node
// Builds the App Store and Google Play images from the simulator screenshots in screens/.
//
//   node store-assets/build.mjs
//
// screens/*.png are 1320×2868 screenshots from the iPhone 18 Pro Max simulator (status bar set
// to 9:41 with `xcrun simctl status_bar … override`); they make the App Store images.
// screens-android/*.png are 1080×2400 screenshots from the Android emulator (Medium Phone,
// status bar set with SystemUI demo mode); they make the Google Play images.
// Each page is an HTML file rendered with headless Chrome at the exact pixel size the store asks for.
//
// Output:
//   app-store/01-scan.png …     1320×2868  App Store, 6.9" iPhone
//   app-store-6.3/01-scan.png … 1206×2622  App Store, 6.1"/6.3" iPhone (the 6.9" image scaled down;
//                                         the two aspect ratios differ by under 0.1%)
//   google-play/01-scan.png …   1080×1920  Google Play phone screenshots
//   app-store-title/title.png   3840×1646  App Store title image (product page header)
//   google-play/icon-512.png    512×512    Google Play app icon
//   google-play/feature.png     1024×500   Google Play feature graphic
//   app-store/en/, app-store-6.3/en/, app-store-title/en/, google-play/en/   the same in English (from screens/en/, screens-android/en/)

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TMP = join(DIR, '.tmp');

// Captions avoid counts (cards, sets…) so they stay true as the database grows.
const SHOTS = [
  { file: 'scan', zh: ['拍一下，就認得', '手機離線辨識卡名與版本'], en: ['Snap it, know it', 'Reads the card name and edition, even offline'] },
  { file: 'inventory', zh: ['收藏值多少，一眼就知道', '依 TCGplayer 市價自動估算'], en: ['See what your collection is worth', 'Valued at TCGplayer market prices'] },
  { file: 'card', zh: ['每張卡的完整資料', '卡圖、效果、版本與稀有度'], en: ['Everything about every card', 'Art, effects, editions and rarity'] },
  { file: 'prices', zh: ['普卡、閃卡分開估價', '每個版本的市價一次看'], en: ['Normal and foil, priced apart', 'Market prices for every edition'] },
  { file: 'wishlist', zh: ['想要的卡，先記下來', '算好全部買齊要花多少'], en: ['Keep track of the cards you want', 'See what it costs to get them all'] },
  { file: 'database', zh: ['全系列卡片隨你查', '依元素、類型篩選，一鍵加入'], en: ['Look up any card', 'Filter by element and type, add in one tap'] },
];

// Chinese images come from screens*/ and go to app-store/ and google-play/; English ones from
// screens*/en/ to app-store/en/ and google-play/en/.
const LANGS = [
  { key: 'zh', folder: '', feature: ['掃描卡片．管理收藏', 'Grand Archive 卡片辨識與市價'] },
  { key: 'en', folder: 'en/', feature: ['Scan cards.<br>Track your collection.', 'Grand Archive card scanner & prices'] },
];

const FONT = `-apple-system, "PingFang TC", "Heiti TC", sans-serif`;
const GOLD = 'linear-gradient(135deg, #F6E3B4 0%, #E2C27A 45%, #B38A45 100%)';

const css = (w, h) => `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: #0B0B0D; font-family: ${FONT}; }
  body {
    background:
      radial-gradient(ellipse 80% 45% at 50% 0%, rgba(226, 194, 122, 0.20), transparent 70%),
      radial-gradient(ellipse 70% 40% at 50% 100%, rgba(226, 194, 122, 0.10), transparent 70%),
      #0B0B0D;
  }
  .gold { background: ${GOLD}; -webkit-background-clip: text; background-clip: text; color: transparent; }
`;

// Phone screenshot with a rounded frame; `extra` is drawn on top of the screen (same coordinates
// as the device's screenshot, scaled with it).
function phone(device, file, width, extra = '') {
  const s = width / device.w;
  const h = Math.round(device.h * s);
  const r = Math.round(device.radius * s);
  const bezel = Math.max(6, Math.round(22 * s));
  return `
    <div style="position: relative; width: ${width + bezel * 2}px; height: ${h + bezel * 2}px; padding: ${bezel}px;
                border-radius: ${r + bezel}px; background: linear-gradient(160deg, #3a332a, #15130f 40%, #2a251d);
                box-shadow: 0 0 0 2px rgba(226,194,122,0.35), 0 40px 120px rgba(0,0,0,0.7), 0 0 160px rgba(226,194,122,0.12);">
      <div style="position: relative; width: ${width}px; height: ${h}px; border-radius: ${r}px; overflow: hidden;">
        <img src="${device.dir}/${file}.png" style="width: 100%; height: 100%; display: block;">
        <div style="position: absolute; left: 0; top: 0; width: ${device.w}px; height: ${device.h}px; transform: scale(${s}); transform-origin: 0 0;">${extra}</div>
      </div>
    </div>`;
}

// The scan screenshot comes from a photo picked from the album, so the camera area is empty:
// show the card that was recognized inside the viewfinder brackets.
// `area` is the empty camera area above the result sheet, `card` the card's box, both in the
// device's screenshot pixels.
function scanExtra(device) {
  const { area, card } = device.scan;
  const k = card.w / 630;
  const len = Math.round(120 * k), line = Math.round(12 * k), out = Math.round(36 * k);
  const corner = (pos) => {
    const [v, hz] = pos.split(' ');
    return `<div style="position: absolute; ${v}: -${out}px; ${hz}: -${out}px; width: ${len}px; height: ${len}px;
      border-${v}: ${line}px solid #E2C27A; border-${hz}: ${line}px solid #E2C27A; border-${v}-${hz}-radius: ${out}px;"></div>`;
  };
  return `
    <div style="position: absolute; left: 0; top: ${area.top}px; width: ${device.w}px; height: ${area.h}px;
                background: radial-gradient(ellipse at 50% 55%, #2a2418 0%, #0d0c0a 75%);"></div>
    <div style="position: absolute; left: ${(device.w - card.w) / 2}px; top: ${card.top}px; width: ${card.w}px; height: ${Math.round(card.w * 1.4)}px;">
      <img src="screens/scan-card.jpg" style="width: 100%; height: 100%; border-radius: ${Math.round(28 * k)}px; display: block;
           transform: rotate(-3deg); box-shadow: 0 30px 80px rgba(0,0,0,0.8);">
      ${corner('top left')}${corner('top right')}${corner('bottom left')}${corner('bottom right')}
    </div>`;
}

const IOS = { dir: 'screens', w: 1320, h: 2868, radius: 150, scan: { area: { top: 150, h: 1090 }, card: { top: 230, w: 630 } } };
const ANDROID = { dir: 'screens-android', w: 1080, h: 2400, radius: 110, scan: { area: { top: 120, h: 860 }, card: { top: 190, w: 450 } } };

function screenshotPage(device, lang, shot, w, h, layout) {
  const [title, sub] = shot[lang.key];
  const extra = shot.file === 'scan' ? scanExtra(device) : '';
  const p = layout.phoneWidth;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(w, h)}</style></head><body>
    <div style="position: absolute; top: ${layout.textTop}px; width: 100%; text-align: center; padding: 0 ${layout.pad}px;">
      <div class="gold" style="font-size: ${layout.title}px; font-weight: 700; letter-spacing: 0.02em; line-height: 1.2; text-wrap: ${lang.key === 'en' ? 'balance' : 'wrap'};">${title}</div>
      <div style="margin-top: ${Math.round(layout.sub * 0.6)}px; font-size: ${layout.sub}px; color: #CFC6B4; letter-spacing: 0.04em;">${sub}</div>
    </div>
    <div style="position: absolute; left: 50%; top: ${layout.phoneTop}px; transform: translateX(-50%);">${phone(device, lang.folder + shot.file, p, extra)}</div>
  </body></html>`;
}

function featurePage(lang) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(1024, 500)}
    body { background: radial-gradient(ellipse 60% 90% at 78% 50%, rgba(226,194,122,0.22), transparent 70%), #0B0B0D; }
  </style></head><body>
    <div style="position: absolute; left: 64px; top: ${lang.key === 'en' ? 120 : 150}px;${lang.key === 'en' ? ' width: 520px;' : ''}">
      <img src="../assets/brand/cardsenal-logo-horizontal-gold.png" style="width: 420px; display: block;">
      <div style="margin-top: 34px; font-size: ${lang.key === 'en' ? 36 : 40}px;${lang.key === 'en' ? ' line-height: 1.25;' : ''} font-weight: 700; color: #F3E7CC; letter-spacing: 0.04em;">${lang.feature[0]}</div>
      <div style="margin-top: 14px; font-size: ${lang.key === 'en' ? 22 : 24}px;${lang.key === 'en' ? ' line-height: 1.35;' : ''} color: #B9AF9B; letter-spacing: 0.06em;">${lang.feature[1]}</div>
    </div>
    <div style="position: absolute; left: 640px; top: 40px; transform: rotate(8deg); transform-origin: top left;">${phone(ANDROID, lang.folder + 'inventory', 300)}</div>
  </body></html>`;
}

// App Store title image (the large header on the product page), 3840×1646. Everything stays
// inside the middle ~80% so it survives the crops the App Store applies on smaller screens.
function heroPage(lang) {
  const en = lang.key === 'en';
  const phones = [
    { file: 'scan', left: 2130, top: 250, rot: -8, w: 560 },
    { file: 'card', left: 3050, top: 250, rot: 8, w: 560 },
    { file: 'inventory', left: 2540, top: 120, rot: 0, w: 640 },
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(3840, 1646)}
    body { background:
      radial-gradient(ellipse 45% 85% at 72% 50%, rgba(226,194,122,0.24), transparent 70%),
      radial-gradient(ellipse 40% 70% at 20% 30%, rgba(226,194,122,0.10), transparent 70%), #0B0B0D; }
  </style></head><body>
    <div style="position: absolute; left: 420px; top: ${en ? 470 : 500}px; width: 1550px;">
      <img src="../assets/brand/cardsenal-logo-horizontal-gold.png" style="width: 1150px; display: block;">
      <div class="gold" style="margin-top: 90px; font-size: ${en ? 112 : 128}px; font-weight: 700; letter-spacing: 0.04em; line-height: 1.2;">${lang.feature[0]}</div>
      <div style="margin-top: 40px; font-size: ${en ? 60 : 64}px; color: #CFC6B4; letter-spacing: 0.05em;">${lang.feature[1]}</div>
    </div>
    ${phones
      .map(
        (p) => `<div style="position: absolute; left: ${p.left}px; top: ${p.top}px; transform: rotate(${p.rot}deg); transform-origin: 50% 50%;">${phone(IOS, lang.folder + p.file, p.w, p.file === 'scan' ? scanExtra(IOS) : '')}</div>`,
      )
      .join('')}
  </body></html>`;
}

function render(html, out, w, h) {
  const page = join(DIR, `_${w}x${h}.html`);
  writeFileSync(page, html);
  mkdirSync(dirname(out), { recursive: true });
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--user-data-dir=${TMP}`, `--window-size=${w},${h}`, `--screenshot=${out}`, `file://${page}`,
  ], { stdio: 'ignore' });
  rmSync(page);
  // Store PNGs must not have an alpha channel.
  execFileSync('sips', ['-s', 'format', 'jpeg', out, '--out', `${out}.jpg`], { stdio: 'ignore' });
  execFileSync('sips', ['-s', 'format', 'png', `${out}.jpg`, '--out', out], { stdio: 'ignore' });
  rmSync(`${out}.jpg`);
  console.log(out.replace(`${ROOT}/`, ''));
}

const IPHONE = { phoneWidth: 1000, phoneTop: 600, textTop: 190, title: 104, sub: 50, pad: 60 };
const PLAY = { phoneWidth: 630, phoneTop: 460, textTop: 150, title: 76, sub: 38, pad: 50 };

for (const lang of LANGS) {
  SHOTS.forEach((shot, i) => {
    const name = `${lang.folder}${String(i + 1).padStart(2, '0')}-${shot.file}.png`;
    render(screenshotPage(IOS, lang, shot, 1320, 2868, IPHONE), join(DIR, 'app-store', name), 1320, 2868);
    const small = join(DIR, 'app-store-6.3', name);
    mkdirSync(dirname(small), { recursive: true });
    execFileSync('sips', ['-z', '2622', '1206', join(DIR, 'app-store', name), '--out', small], { stdio: 'ignore' });
    render(screenshotPage(ANDROID, lang, shot, 1080, 1920, PLAY), join(DIR, 'google-play', name), 1080, 1920);
  });
  render(featurePage(lang), join(DIR, 'google-play', `${lang.folder}feature.png`), 1024, 500);
  render(heroPage(lang), join(DIR, 'app-store-title', `${lang.folder}title.png`), 3840, 1646);
}

execFileSync('sips', ['-z', '512', '512', join(ROOT, 'assets/images/icon.png'), '--out', join(DIR, 'google-play', 'icon-512.png')], { stdio: 'ignore' });
console.log('store-assets/google-play/icon-512.png');
rmSync(TMP, { recursive: true, force: true });
