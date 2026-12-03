// On web, expo-sqlite runs in a worker that loads in the background, and its synchronous
// calls (getItemSync / setItemSync) throw until it has. The root layout waits for
// `storageReady` before rendering any screen, so the stores below can keep using the
// synchronous API. On iOS / Android the database is available right away.

import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

let ready = Platform.OS !== 'web';

// The synchronous calls also need SharedArrayBuffer, i.e. the COEP/COOP headers. The dev server
// sends them on every page except the bare root URL, which Expo serves before metro.config.js
// can add headers.
if (__DEV__ && !ready && typeof self !== 'undefined' && !self.crossOriginIsolated) {
  console.warn(
    'Local storage needs the COEP/COOP headers, which the dev server does not send for "/". ' +
      'Open another page instead, e.g. http://localhost:8081/inventory',
  );
}

export const storageReady: Promise<void> = ready
  ? Promise.resolve()
  : // Any async call waits for the worker to load and opens the database.
    Storage.getItemAsync('__storage_ready').then(
      () => {
        ready = true;
      },
      (err: unknown) => {
        console.error('Local storage failed to open', err);
        ready = true; // render anyway; the stores fall back to empty values
      },
    );

export const isStorageReady = () => ready;
