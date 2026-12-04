// Member session and cloud sync. Screens use useAuth() and the actions below; the actual
// server calls go to src/lib/backend (test mode or the real API, see .env.example).
//
// While signed in, every change to the inventory or wishlist is sent to the cloud as a
// per-card API call (put / delete / clear, see backend/changes.ts) half a second later.
// Changes wait in a queue kept on the device, so edits made offline are sent once the
// server is reachable again. The first sync after signing in merges the cloud copy into
// the device, which is how a collection comes back after reinstalling the app. A full sync
// (at startup, when the app comes back to the foreground, and "立即同步") also pulls the
// cloud copy, so changes made on another device show up.

import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { backend, type Session } from './backend';
import { ApiError } from './backend/api';
import { diffCollection, enqueue } from './backend/changes';
import type { CollectionChange } from './backend/types';
import { exportData } from './export';
import { tr } from './i18n';
import { getCollection, replaceCollection, subscribeCollection } from './inventory';
import { storageReady } from './storage-ready';
import { hasSecureStore, readToken, writeToken } from './token-store';

export const isTestMode = backend.kind === 'mock';

type AuthState = {
  session: Session | null;
  /** ISO time of the last successful sync on this device; null = never synced here */
  lastSyncedAt: string | null;
  syncing: boolean;
  syncError: string | null;
};

const KEY = 'auth.v1';
// The user and sync time are kept here; the token goes to the Keychain / Keystore when the app
// has expo-secure-store (token-store.ts), and is stored here as '' then.
type Persisted = Pick<AuthState, 'session' | 'lastSyncedAt'>;
const SIGNED_OUT: Persisted = { session: null, lastSyncedAt: null };

let savedToken: string | null | undefined; // last token written to the secure store
let tokenSecured = false;

function save(state: Persisted) {
  const { session } = state;
  const token = session?.token ?? null;
  // State changes often while syncing; the Keychain is only written when the token changes.
  if (token !== savedToken) {
    tokenSecured = writeToken(token);
    savedToken = token;
  }
  const secured = tokenSecured;
  const stored = session && secured ? { ...state, session: { ...session, token: '' } } : state;
  Storage.setItemSync(KEY, JSON.stringify(stored));
}

function loadPersisted(): Persisted {
  let state = SIGNED_OUT;
  try {
    const raw = Storage.getItemSync(KEY);
    if (raw) state = JSON.parse(raw) as Persisted;
  } catch {}
  if (!state.session) return state;
  if (state.session.token) {
    // Kept here by an older build, or there is no secure store: move it over when there is one.
    if (hasSecureStore) save(state);
    return state;
  }
  const token = readToken();
  return token ? { ...state, session: { ...state.session, token } } : SIGNED_OUT;
}

// Read on first use rather than at import: on web storage is only readable once the root
// layout has waited for storageReady (see storage-ready.ts).
let loadedState: AuthState | null = null;
const current = () => (loadedState ??= { ...loadPersisted(), syncing: false, syncError: null });
const listeners = new Set<() => void>();

function setState(patch: Partial<AuthState>) {
  const state = (loadedState = { ...current(), ...patch });
  save({ session: state.session, lastSyncedAt: state.lastSyncedAt });
  listeners.forEach((l) => l());
}

export function useAuth() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    current,
  );
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

function requireSession(): Session {
  const { session } = current();
  if (!session) throw new Error(tr('尚未登入', 'Not signed in'));
  return session;
}

// ---- sign in / out ---------------------------------------------------------

export function requestSignInCode(email: string) {
  return backend.requestCode(email.trim().toLowerCase());
}

/** Cards on each side when both the device and the account already have some. */
export type SignInCounts = { device: number; cloud: number };
/** merge: keep both; cloud: drop this device's cards and use the account's; cancel: stay signed out. */
export type SignInChoice = 'merge' | 'cloud' | 'cancel';

const cardCount = (c: ReturnType<typeof getCollection>) =>
  c.inventory.reduce((n, i) => n + i.quantity, 0) + c.wishlist.reduce((n, i) => n + (i.quantity ?? 1), 0);

/**
 * Verifies the code, then merges the cloud collection into this device. When this device has
 * cards from before signing in and the account has cards too, `choose` decides first.
 * Returns false if the user cancelled.
 */
export async function signIn(email: string, code: string, choose?: (counts: SignInCounts) => Promise<SignInChoice>) {
  const session = await backend.verifyCode(email.trim().toLowerCase(), code.trim());
  const device = cardCount(getCollection());
  if (device > 0 && choose) {
    const cloud = cardCount(await backend.getCollection(session.token));
    if (cloud > 0) {
      const choice = await choose({ device, cloud });
      if (choice === 'cancel') return false;
      // Still signed out here, so clearing isn't sent to the cloud; the merge then just pulls.
      if (choice === 'cloud') replaceCollection({ inventory: [], wishlist: [] });
    }
  }
  setState({ session, lastSyncedAt: null, syncError: null });
  await syncNow();
  return true;
}

/**
 * Signs out and empties the inventory and wishlist on this device, so the next account signed in
 * here starts from its own cloud copy instead of merging someone else's cards. Call
 * sendPendingChanges first: changes still waiting are dropped.
 */
export function signOut({ keepCollection = false } = {}) {
  setQueue([]);
  setState({ session: null, lastSyncedAt: null, syncing: false, syncError: null });
  // Signed out now, so clearing isn't queued as deletions for the cloud.
  if (!keepCollection) replaceCollection({ inventory: [], wishlist: [] });
}

/** Tries to send the changes still waiting; returns how many could not be sent (e.g. offline). */
export async function sendPendingChanges(): Promise<number> {
  if (current().session && getQueue().length) await runSync('push');
  return getQueue().length;
}

export async function updateDisplayName(displayName: string) {
  const user = await backend.updateProfile(requireSession().token, { displayName });
  setState({ session: { ...requireSession(), user } });
}

/** Emails this device's inventory and wishlist as an Excel file; returns the address it went to. */
export async function emailCollection(): Promise<string> {
  const { inventory, wishlist } = getCollection();
  const { email } = await backend.emailExport(requireSession().token, exportData(inventory, wishlist));
  return email;
}

/** Deletes the account and its cloud data; the collection stays on this device. */
export async function deleteAccount() {
  await backend.deleteAccount(requireSession().token);
  signOut({ keepCollection: true });
}

// ---- sync ------------------------------------------------------------------

const QUEUE_KEY = 'sync.queue.v1';
/** Changes not yet accepted by the server, oldest first (loaded on first use, like the state). */
let queue: CollectionChange[] | null = null;

function getQueue(): CollectionChange[] {
  if (!queue) {
    try {
      queue = JSON.parse(Storage.getItemSync(QUEUE_KEY) ?? '[]') as CollectionChange[];
    } catch {
      queue = [];
    }
  }
  return queue;
}

function setQueue(next: CollectionChange[]) {
  queue = next;
  Storage.setItemSync(QUEUE_KEY, JSON.stringify(next));
}

/** The collection as of the last change seen, to diff the next change against. */
let lastSeen: ReturnType<typeof getCollection> | null = null;
let applyingRemote = false;

function applyRemote(cloud: ReturnType<typeof getCollection>) {
  applyingRemote = true;
  try {
    replaceCollection(cloud);
  } finally {
    applyingRemote = false;
  }
  lastSeen = getCollection();
}

/** Sends the waiting changes in order; stops at the first one that could not be delivered. */
async function flush(token: string) {
  while (getQueue().length) {
    const change = getQueue()[0];
    try {
      await backend.applyChange(token, change);
    } catch (err) {
      // The server refused this change itself (bad data): drop it so it doesn't block the rest.
      // Anything else (offline, server down, signed out, rate limited) stops here and retries later.
      const refused = err instanceof ApiError && err.status >= 400 && err.status < 500 && ![401, 429].includes(err.status);
      if (!refused) throw err;
      console.warn('The server refused a change; dropping it', change, err.message);
    }
    // A newer change to the same card may have replaced it meanwhile; only remove this one.
    setQueue(getQueue().filter((c) => c !== change));
  }
}

/**
 * push: send waiting changes. full: also merge (first time on this device) or pull the cloud
 * copy, so changes from other devices show up.
 */
async function syncOnce(kind: 'push' | 'full') {
  const session = current().session;
  if (!session) return;
  const stillSignedIn = () => current().session?.token === session.token;
  setState({ syncing: true, syncError: null });
  try {
    if (!current().lastSyncedAt) {
      // First sync on this device: the server merges both copies (and has everything after).
      const cloud = await backend.sync(session.token, 'merge', getCollection());
      if (!stillSignedIn()) return;
      setQueue([]);
      applyRemote(cloud);
    } else {
      await flush(session.token);
      if (kind === 'full' && stillSignedIn() && getQueue().length === 0) {
        const cloud = await backend.getCollection(session.token);
        // Only take the cloud copy if nothing was edited while it was loading.
        if (stillSignedIn() && getQueue().length === 0) applyRemote(cloud);
      }
    }
    if (stillSignedIn()) setState({ syncing: false, lastSyncedAt: new Date().toISOString() });
  } catch (err) {
    if (!stillSignedIn()) return;
    setState({ syncing: false, syncError: errorMessage(err) });
    if (getQueue().length) scheduleRetry();
  }
}

// One sync at a time; a request that arrives meanwhile runs once afterwards.
let running: Promise<void> | null = null;
let again: 'push' | 'full' | null = null;

function runSync(kind: 'push' | 'full'): Promise<void> {
  if (running) {
    if (kind === 'full' || !again) again = kind;
    return running;
  }
  running = (async () => {
    try {
      await syncOnce(kind);
    } finally {
      running = null;
    }
    const next = again;
    again = null;
    if (next && current().session) await runSync(next);
  })();
  return running;
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (current().session) runSync('push');
  }, 30_000);
}

/** Syncs now: merges the first time on this device; afterwards sends waiting changes and pulls. */
export async function syncNow() {
  requireSession();
  await runSync('full');
}

// Queue each local edit as per-card changes and send them shortly after.
let pending: ReturnType<typeof setTimeout> | null = null;
subscribeCollection(() => {
  const next = getCollection();
  const prev = lastSeen;
  lastSeen = next;
  if (applyingRemote || !prev || !current().session || !current().lastSyncedAt) return;
  const changes = diffCollection(prev, next);
  if (!changes.length) return;
  setQueue(enqueue(getQueue(), changes));
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    if (current().session) runSync('push');
  }, 500);
});

// Once storage can be read: remember the starting collection, then sync (sends anything left
// from last time and pulls). Again whenever the app comes back to the foreground.
storageReady.then(() => {
  lastSeen = getCollection();
  if (current().session) runSync('full');
});
AppState.addEventListener('change', (status) => {
  if (status === 'active' && lastSeen && current().session) runSync('full');
});
