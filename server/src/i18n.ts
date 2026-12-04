// Language of a request: the app sends Accept-Language (zh-TW or en) so error messages, emails
// and the Excel file match the app. App builds from before that header existed are Chinese-only,
// so no header means Chinese.

export type Lang = 'zh' | 'en';

/** A message in both languages; HttpError and the mail texts carry these. */
export type Text = { zh: string; en: string };

export const t = (zh: string, en: string): Text => ({ zh, en });

export function langOf(header: string | string[] | undefined): Lang {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) return 'zh';
  // Tags in the order given (q-values aside, the app sends a single tag). `*` (what fetch sends
  // when nothing is set) says nothing, so it counts as no header.
  let any = false;
  for (const part of value.split(',')) {
    const code = part.trim().split(';')[0].toLowerCase().split('-')[0];
    if (code === 'zh') return 'zh';
    if (code === 'en') return 'en';
    if (code && code !== '*') any = true;
  }
  return any ? 'en' : 'zh';
}
