// Member session and cloud sync. Screens use useAuth() and the actions below; the actual
// server calls go to src/lib/backend (test mode or the real API, see .env.example).
//
// While signed in, every change to the inventory or wishlist is pushed to the cloud a few
// seconds later. The first sync after signing in merges the cloud copy into the device,
// which is how a collection comes back after reinstalling the app.

import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { backend, type Session, type SyncMode } from './backend';
import { getCollection, replaceCollection, subscribeCollection } from './inventory';

export const isTestMode = backend.kind === 'mock';

type AuthState = {
  session: Session | null;
  /** ISO time of the last successful sync on this device; null = never synced here */
  lastSyncedAt: string | null;
  syncing: boolean;
  syncError: string | null;
};

const KEY = 'auth.v1';
// NOTE: for the real server, move the token into expo-secure-store (Keychain/Keystore).
type Persisted = Pick<AuthState, 'session' | 'lastSyncedAt'>;

function loadPersisted(): Persisted {
  try {
    const raw = Storage.getItemSync(KEY);
    if (raw) return JSON.parse(raw) as Persisted;
  } catch {}
  return { session: null, lastSyncedAt: null };
}

// Read on first use rather than at import: on web storage is only readable once the root
// layout has waited for storageReady (see storage-ready.ts).
let loadedState: AuthState | null = null;
const current = () => (loadedState ??= { ...loadPersisted(), syncing: false, syncError: null });
const listeners = new Set<() => void>();

function setState(patch: Partial<AuthState>) {
  const state = (loadedState = { ...current(), ...patch });
  const persisted: Persisted = { session: state.session, lastSyncedAt: state.lastSyncedAt };
  Storage.setItemSync(KEY, JSON.stringify(persisted));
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
  if (!session) throw new Error('尚未登入');
  return session;
}

// ---- sign in / out ---------------------------------------------------------

export function requestSignInCode(email: string) {
  return backend.requestCode(email.trim().toLowerCase());
}

/** Verifies the code, then merges the cloud collection into this device. */
export async function signIn(email: string, code: string) {
  const session = await backend.verifyCode(email.trim().toLowerCase(), code.trim());
  setState({ session, lastSyncedAt: null, syncError: null });
  await syncNow();
}

/** Signs out; the collection stays on this device. */
export function signOut() {
  setState({ session: null, lastSyncedAt: null, syncing: false, syncError: null });
}

export async function updateDisplayName(displayName: string) {
  const user = await backend.updateProfile(requireSession().token, { displayName });
  setState({ session: { ...requireSession(), user } });
}

/** Deletes the account and its cloud data; the collection stays on this device. */
export async function deleteAccount() {
  await backend.deleteAccount(requireSession().token);
  signOut();
}

// ---- sync ------------------------------------------------------------------

let applyingRemote = false;
let pending: ReturnType<typeof setTimeout> | null = null;
/** a change arrived while a sync was running: sync once more afterwards */
let rerun = false;

/** Syncs now: "merge" the first time on this device, "push" afterwards. */
export async function syncNow() {
  const session = requireSession();
  if (current().syncing) {
    rerun = true;
    return;
  }
  const mode: SyncMode = current().lastSyncedAt ? 'push' : 'merge';
  setState({ syncing: true, syncError: null });
  try {
    const cloud = await backend.sync(session.token, mode, getCollection());
    if (current().session?.token !== session.token) return; // signed out meanwhile
    applyingRemote = true;
    try {
      replaceCollection(cloud);
    } finally {
      applyingRemote = false;
    }
    setState({ syncing: false, lastSyncedAt: cloud.syncedAt });
  } catch (err) {
    setState({ syncing: false, syncError: errorMessage(err) });
  }
  if (rerun && current().session) {
    rerun = false;
    await syncNow();
  }
}

// Push local edits a few seconds after the last change.
subscribeCollection(() => {
  if (applyingRemote || !current().session || !current().lastSyncedAt) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    if (current().session) syncNow();
  }, 3000);
});
