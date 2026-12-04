// The app's language: Traditional Chinese when the phone's preferred language is Chinese,
// English otherwise. Read once at startup — iOS restarts the app when the language changes.
//
// Strings sit next to the code that shows them as tr('中文', 'English') pairs rather than in a key
// table: with two languages that keeps each screen readable and nothing to keep in sync.
// Card names, types and effects come from the official database and stay in English.

import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type Lang = 'zh' | 'en';

type LocalizationModule = typeof import('expo-localization');

function preferredLanguages(): string[] {
  // Builds from before expo-localization was added don't have its native module; Hermes' Intl
  // still knows the device locale there (and on web).
  if (Platform.OS === 'web' || requireOptionalNativeModule('ExpoLocalization')) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getLocales } = require('expo-localization') as LocalizationModule;
      return getLocales().map((l) => l.languageTag);
    } catch {}
  }
  try {
    return [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

/** First preferred language we have: Chinese (any script) → zh, anything else → en. */
export function pickLang(tags: string[]): Lang {
  for (const tag of tags) {
    const code = tag.toLowerCase().split(/[-_]/)[0];
    if (code === 'zh') return 'zh';
    if (code === 'en') return 'en';
  }
  return 'en';
}

export const lang: Lang = pickLang(preferredLanguages());
export const isZh = lang === 'zh';

/** The string for the app's language. */
export const tr = (zh: string, en: string) => (isZh ? zh : en);

/** "1 card" / "2 cards" in English; Chinese has no plural. */
export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Numbers with thousands separators in the app's language. */
export const formatNumber = (n: number) => n.toLocaleString(isZh ? 'zh-TW' : 'en-US');

/** A date in the app's language, e.g. 2026/12/3 or Dec 3, 2026. */
export const formatDate = (d: Date) =>
  isZh
    ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
    : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
