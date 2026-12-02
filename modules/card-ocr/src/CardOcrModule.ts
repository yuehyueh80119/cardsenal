import { NativeModule, requireNativeModule } from 'expo';

import type { RecognizedLine } from './CardOcr.types';

declare class CardOcrModule extends NativeModule<{}> {
  /** Runs on-device text recognition on a local image file (file:// URI or path). */
  recognizeTextAsync(uri: string): Promise<RecognizedLine[]>;
}

export default requireNativeModule<CardOcrModule>('CardOcr');
