import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { RecognizedLine } from './CardOcr.types';

declare class CardOcrModule extends NativeModule<{}> {
  /** Runs on-device text recognition on a local image file (file:// URI or path). */
  recognizeTextAsync(uri: string): Promise<RecognizedLine[]>;
}

// Optional so the rest of the app still runs where the module isn't built in (Expo Go);
// src/lib/ocr.ts shows a message instead of scanning there.
export default requireOptionalNativeModule<CardOcrModule>('CardOcr');
