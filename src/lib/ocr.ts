import CardOcr from '../../modules/card-ocr';

import type { OcrLine } from './match';

/**
 * Runs on-device text recognition on a photo (Apple Vision on iOS, Google ML Kit
 * on Android; both work offline) and returns its lines from top to bottom, each
 * with its vertical position as a 0..1 fraction of the image height.
 */
export async function recognizeLines(uri: string): Promise<OcrLine[]> {
  const lines = await CardOcr.recognizeTextAsync(uri);
  return lines
    .map((l) => ({ text: l.text, y: l.top }))
    .sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
}
