// Keeps the app current without a store update:
// - prices: fetched from our server on launch and when the app comes back to the foreground
//   (prices.ts checks at most hourly);
// - EAS Update (new card data, fixes): expo-updates downloads a new update on launch by itself, but
//   would only run it on the next launch. When the download finishes within a few seconds of the
//   app opening, the app reloads straight into it, so the user sees the new version right away.
//   Coming back to the foreground after a while also checks, with the same few-second window, so
//   the app never reloads in the middle of being used. A slower download waits for the next launch.

import type * as UpdatesModule from 'expo-updates';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { refreshPrices } from './prices';

/** An update ready this soon after the app opens (or returns) is applied at once. */
const APPLY_WITHIN_MS = 8_000;
/** Time in the background after which returning to the app checks for an update. */
const RECHECK_AFTER_MS = 30 * 60_000;

// expo-updates throws on import in a build without its native module (an old development build);
// a missing updater must not take the app down with it.
let Updates: typeof UpdatesModule | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import can't be caught
  Updates = require('expo-updates') as typeof UpdatesModule;
} catch {
  Updates = undefined;
}
const noUpdates = () => ({ isUpdatePending: false });
const useUpdates = Updates?.useUpdates ?? noUpdates;
// It only works in release builds (not in development or Expo Go).
const updatesOn = !__DEV__ && !!Updates?.isEnabled;
/** When this JavaScript bundle started: a reload into an update starts the clock again. */
const launchedAt = Date.now();

export function useAppUpdates() {
  const { isUpdatePending } = useUpdates();
  /** When the app opened or came back to the foreground. */
  const openedAt = useRef(launchedAt);

  // The automatic launch check (or a foreground check below) downloaded an update.
  useEffect(() => {
    if (updatesOn && isUpdatePending && Date.now() - openedAt.current < APPLY_WITHIN_MS) {
      Updates!.reloadAsync().catch(() => {});
    }
  }, [isUpdatePending]);

  useEffect(() => {
    void refreshPrices();
    let backgroundAt = 0;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        backgroundAt ||= Date.now();
        return;
      }
      const away = backgroundAt ? Date.now() - backgroundAt : 0;
      backgroundAt = 0;
      void refreshPrices();
      if (!updatesOn || away < RECHECK_AFTER_MS) return;
      openedAt.current = Date.now();
      Updates!.checkForUpdateAsync()
        .then((r) => (r.isAvailable ? Updates!.fetchUpdateAsync() : undefined))
        .catch(() => {}); // offline: the next launch checks again
    });
    return () => sub.remove();
  }, []);
}
