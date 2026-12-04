// Test-mode backend: everything happens inside the app with fake data and fake delays,
// so the member screens can be tried before the real PostgreSQL server exists.
//
// - Any email works; the code is always 123456.
// - A new account's "cloud" starts with a few sample cards, so the first sign-in
//   visibly restores data into the inventory and wishlist.
// - The fake cloud lives in the same on-device store as everything else, so (unlike the
//   real server) it is lost when the app is deleted.

import Storage from 'expo-sqlite/kv-store';

import { cardBySlug } from '../card-index';
import { tr } from '../i18n';
import { refFromIndex, type InventoryItem, type WishlistItem } from '../inventory';
import { mergeInventory, mergeWishlist } from './merge';
import type { Backend, CloudData, Session, User } from './types';

export const MOCK_CODE = '123456';

type MockAccount = { user: User; cloud: CloudData };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const accountKey = (email: string) => `mock.account.${email.toLowerCase()}`;
const tokenFor = (user: User) => `mock-token.${user.email.toLowerCase()}`;

function load(email: string): MockAccount | null {
  const raw = Storage.getItemSync(accountKey(email));
  return raw ? (JSON.parse(raw) as MockAccount) : null;
}

function save(account: MockAccount) {
  Storage.setItemSync(accountKey(account.user.email), JSON.stringify(account));
}

function fromToken(token: string): MockAccount {
  const email = token.replace(/^mock-token\./, '');
  const account = load(email);
  if (!account) throw new Error(tr('登入已失效，請重新登入', 'Your session has expired. Please sign in again.'));
  return account;
}

/** A few real cards from the index so the sample data looks like a real collection. */
function sampleCloud(): CloudData {
  const now = Date.now();
  const inv = (slug: string, quantity: number, daysAgo: number): InventoryItem | null => {
    const entry = cardBySlug.get(slug);
    const ref = entry && refFromIndex(entry);
    return ref ? { ...ref, quantity, addedAt: now - daysAgo * 86_400_000 } : null;
  };
  const wish = (slug: string, daysAgo: number): WishlistItem | null => {
    const entry = cardBySlug.get(slug);
    const ref = entry && refFromIndex(entry);
    return ref ? { ...ref, addedAt: now - daysAgo * 86_400_000 } : null;
  };
  return {
    inventory: [inv('lorraine-arclight-saber', 1, 30), inv('arcane-sight', 3, 21), inv('lavasoul-tiger', 2, 14)].filter(
      (x): x is InventoryItem => x !== null,
    ),
    wishlist: [wish('lorraine-ascendant-wings', 10)].filter((x): x is WishlistItem => x !== null),
    syncedAt: new Date(now - 7 * 86_400_000).toISOString(),
  };
}

export const mockBackend: Backend = {
  kind: 'mock',

  async requestCode(email) {
    await delay(700);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(tr('Email 格式不正確', 'Invalid email address'));
  },

  async verifyCode(email, code): Promise<Session> {
    await delay(600);
    if (code !== MOCK_CODE) throw new Error(tr(`驗證碼錯誤（測試模式請輸入 ${MOCK_CODE}）`, `Wrong code (in test mode, enter ${MOCK_CODE})`));
    let account = load(email);
    if (!account) {
      account = {
        user: {
          id: `mock-${Math.random().toString(36).slice(2, 10)}`,
          email: email.toLowerCase(),
          displayName: email.split('@')[0],
          createdAt: new Date().toISOString(),
        },
        cloud: sampleCloud(),
      };
      save(account);
    }
    return { token: tokenFor(account.user), user: account.user };
  },

  async updateProfile(token, patch) {
    await delay(400);
    const account = fromToken(token);
    const name = patch.displayName.trim();
    if (!name) throw new Error(tr('暱稱不能是空的', 'Display name can’t be empty'));
    account.user = { ...account.user, displayName: name.slice(0, 30) };
    save(account);
    return account.user;
  },

  async sync(token, mode, data) {
    await delay(900);
    const account = fromToken(token);
    const inventory = mode === 'merge' ? mergeInventory(account.cloud.inventory, data.inventory) : data.inventory;
    const wishlist = mode === 'merge' ? mergeWishlist(account.cloud.wishlist, data.wishlist) : data.wishlist;
    account.cloud = { inventory, wishlist, syncedAt: new Date().toISOString() };
    save(account);
    return account.cloud;
  },

  async getCollection(token) {
    await delay(300);
    const { inventory, wishlist } = fromToken(token).cloud;
    return { inventory, wishlist };
  },

  async applyChange(token, change) {
    await delay(150);
    const account = fromToken(token);
    const cloud = account.cloud;
    if (change.list === 'inventory') {
      if (change.op === 'clear') cloud.inventory = [];
      else if (change.op === 'delete') cloud.inventory = cloud.inventory.filter((i) => i.key !== change.key);
      else cloud.inventory = [change.item, ...cloud.inventory.filter((i) => i.key !== change.item.key)];
    } else {
      if (change.op === 'clear') cloud.wishlist = [];
      else if (change.op === 'delete') cloud.wishlist = cloud.wishlist.filter((i) => i.key !== change.key);
      else cloud.wishlist = [change.item, ...cloud.wishlist.filter((i) => i.key !== change.item.key)];
    }
    cloud.syncedAt = new Date().toISOString();
    save(account);
  },

  async deleteAccount(token) {
    await delay(700);
    const account = fromToken(token);
    Storage.removeItemSync(accountKey(account.user.email));
  },

  // Test mode has no mail server: pretend it was sent.
  async emailExport(token) {
    await delay(800);
    return { email: fromToken(token).user.email };
  },
};
