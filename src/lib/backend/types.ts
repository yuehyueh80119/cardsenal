// The contract between the app and the member backend.
//
// Two implementations:
//   - mock.ts: fake in-app backend (test mode), used when EXPO_PUBLIC_API_URL is not set
//   - api.ts:  HTTP client for the real server (PostgreSQL behind a REST API)
// Screens only talk to src/lib/auth.ts, which talks to whichever Backend is active.

import type { InventoryItem, WishlistItem } from '../inventory';

export type User = {
  id: string;
  email: string;
  displayName: string;
  /** ISO timestamp */
  createdAt: string;
};

export type Session = { token: string; user: User };

/** The user's collection as stored in the cloud. */
export type CloudData = {
  inventory: InventoryItem[];
  wishlist: WishlistItem[];
  /** ISO timestamp of the last successful sync */
  syncedAt: string;
};

/**
 * - merge: first sync on this device. The server combines its copy with the device's
 *   (same card edition on both sides → the larger quantity wins) and returns the result.
 *   This is what restores a collection after reinstalling the app.
 * - push: later syncs. The device's copy replaces the cloud copy.
 */
export type SyncMode = 'merge' | 'push';

/** One change to the cloud copy of the collection (one API call). */
export type CollectionChange =
  | { list: 'inventory'; op: 'put'; item: InventoryItem }
  | { list: 'wishlist'; op: 'put'; item: WishlistItem }
  | { list: 'inventory' | 'wishlist'; op: 'delete'; key: string }
  | { list: 'inventory' | 'wishlist'; op: 'clear' };

export interface Backend {
  /** 'mock' shows the test-mode hints in the UI */
  readonly kind: 'mock' | 'api';
  /** Emails a one-time sign-in code. */
  requestCode(email: string): Promise<void>;
  /** Checks the code; creates the account on first sign-in. */
  verifyCode(email: string, code: string): Promise<Session>;
  updateProfile(token: string, patch: { displayName: string }): Promise<User>;
  sync(token: string, mode: SyncMode, data: Omit<CloudData, 'syncedAt'>): Promise<CloudData>;
  /** The cloud copy of the collection. */
  getCollection(token: string): Promise<Omit<CloudData, 'syncedAt'>>;
  /** Applies one change to the cloud copy: add or update a card, remove one, or clear a list. */
  applyChange(token: string, change: CollectionChange): Promise<void>;
  /** Deletes the account and all of its cloud data (required for App Store apps with sign-up). */
  deleteAccount(token: string): Promise<void>;
  /** Emails the collection as an Excel file to the account's address; returns that address. */
  emailExport(token: string, data: ExportData): Promise<{ email: string }>;
}

/** Body of POST /export/email (see server/src/export.ts): rows ready to print in the Excel file. */
export type ExportRow = { name: string; edition: string; rarity: string; finish: string; quantity: number; price: number | null };
export type ExportWishRow = Omit<ExportRow, 'quantity'> & { want: number; owned: number };
export type ExportData = { inventory: ExportRow[]; wishlist: ExportWishRow[]; pricesUpdatedAt?: string };
