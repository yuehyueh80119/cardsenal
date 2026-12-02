import { NativeModule, registerWebModule } from 'expo';

import type { RecognizedLine } from './CardOcr.types';

// Text recognition is only implemented on iOS and Android.
class CardOcrModule extends NativeModule<{}> {
  async recognizeTextAsync(_uri: string): Promise<RecognizedLine[]> {
    throw new Error('Card scanning is not supported on the web.');
  }
}

export default registerWebModule(CardOcrModule, 'CardOcrModule');
