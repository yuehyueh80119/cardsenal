import CardOcr from '../../modules/card-ocr';

import { tr } from './i18n';
import type { OcrLine } from './match';

/** False where the text recognition module isn't built in (Expo Go). */
export const ocrAvailable = CardOcr != null;

/**
 * Runs on-device text recognition on a photo (Apple Vision on iOS, Google ML Kit
 * on Android; both work offline) and returns its lines from top to bottom, each
 * with its vertical position as a 0..1 fraction of the image height.
 */
export async function recognizeLines(uri: string): Promise<OcrLine[]> {
  if (!CardOcr) throw new Error(
      tr(
        '這個版本的 App 沒有內建文字辨識，掃描要用開發版或正式版 App（Expo Go 不支援）',
        "This build of the app has no text recognition. Scanning needs a development or release build (Expo Go doesn't support it).",
      ),
    );
  const lines = await CardOcr.recognizeTextAsync(uri);
  return lines
    .map((l) => ({ text: l.text, y: l.top }))
    .sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
}
