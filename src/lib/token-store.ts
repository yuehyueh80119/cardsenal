// Where the sign-in token is kept: the iOS Keychain / Android Keystore (expo-secure-store), so it
// is not in the plain key-value store with the rest of the app's data.
//
// App builds from before expo-secure-store was added don't have its native module, and an
// over-the-air update can still reach them; there (and on web) the token stays in the key-value
// store as before. Once a build with the module runs, the token moves over (see auth.ts).

import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type SecureStoreModule = typeof import('expo-secure-store');

// Only load expo-secure-store when its native module exists: importing it without one throws.
const secure: SecureStoreModule | null =
  Platform.OS !== 'web' && requireOptionalNativeModule('ExpoSecureStore')
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('expo-secure-store') as SecureStoreModule)
    : null;

const KEY = 'auth.token';

/** false: no secure storage here, so the token stays with the rest of the session. */
export const hasSecureStore = secure !== null;

export function readToken(): string | null {
  try {
    return secure?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

/** Saves the token, or deletes it for null. Returns false when it could not be saved securely. */
export function writeToken(token: string | null): boolean {
  if (!secure) return false;
  try {
    if (token) secure.setItem(KEY, token);
    else void secure.deleteItemAsync(KEY).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
