// Fixed test members for staging and local development, so the app can be tried without
// sending sign-in emails. Never enabled in production (see index.ts).
//
// Each account signs in with TEST_CODE. Sample cards are added only when the account is first
// created, so changes made while testing stay; delete the account in the app to start over.

import type { InventoryItem, WishlistItem } from './merge.ts';

export const TEST_CODE = '000000';

type Card = Omit<WishlistItem, 'key' | 'addedAt' | 'foil' | 'quantity'>;
const card = (slug: string, name: string, editionUuid: string, editionLabel: string, rarity: string): Card => ({
  slug,
  name,
  editionUuid,
  editionLabel,
  rarity,
  image: `/cards/images/${editionUuid}.jpg`,
});

// Real cards from src/data/card-index.json, so the app shows their images and prices.
const ARCLIGHT_SABER = card('lorraine-arclight-saber', 'Lorraine, Arclight Saber', 'VItof3gkKA', 'PRD 010', 'U');
const ARCANE_SIGHT = card('arcane-sight', 'Arcane Sight', 'ecr6nifnz9', 'DOA Alter 242', 'U');
const LAVASOUL_TIGER = card('lavasoul-tiger', 'Lavasoul Tiger', '30j57myje7', 'AMB 111', 'U');
const SPIRIT_OF_FIRE = card('spirit-of-fire', 'Spirit of Fire', 'eslfpwkkbb', 'DOA Alter 001', 'C');
const SPIRIT_OF_WATER = card('spirit-of-water', 'Spirit of Water', 'tmw3rrii17', 'DOA Alter 002', 'C');
const ASCENDANT_WINGS = card('lorraine-ascendant-wings', 'Lorraine, Ascendant Wings', 'Wa5g8PP0Q1', 'P25 001', 'PR');
const ABIDING_FIGURES = card('abiding-figures', 'Abiding Figures', 'bkvMpzvU54', 'DTR Alter 223', 'U');

const DAY = 86_400_000;
const inv = (c: Card, quantity: number, daysAgo: number, foil = false) => ({ c, quantity, daysAgo, foil });
const wish = (c: Card, daysAgo: number, foil = false) => ({ c, daysAgo, foil });

type TestAccount = {
  email: string;
  displayName: string;
  inventory: ReturnType<typeof inv>[];
  wishlist: ReturnType<typeof wish>[];
};

export const TEST_ACCOUNTS: TestAccount[] = [
  {
    email: 'alice@test.cardsenal.com',
    displayName: 'Alice（測試）',
    inventory: [
      inv(ARCLIGHT_SABER, 1, 30),
      inv(ARCANE_SIGHT, 3, 21),
      inv(LAVASOUL_TIGER, 2, 14),
      inv(LAVASOUL_TIGER, 1, 10, true),
      inv(SPIRIT_OF_FIRE, 4, 5),
    ],
    wishlist: [wish(ASCENDANT_WINGS, 10), wish(ABIDING_FIGURES, 2, true)],
  },
  {
    email: 'bob@test.cardsenal.com',
    displayName: 'Bob（測試）',
    inventory: [inv(SPIRIT_OF_WATER, 2, 3)],
    wishlist: [],
  },
  {
    // starts empty: for trying the first sign-in merge with cards already on the device
    email: 'carol@test.cardsenal.com',
    displayName: 'Carol（測試）',
    inventory: [],
    wishlist: [],
  },
];

export const findTestAccount = (email: string) => TEST_ACCOUNTS.find((a) => a.email === email);

const keyOf = (c: Card, foil: boolean) => `${c.slug}:${c.editionUuid}${foil ? ':foil' : ''}`;

/** The items a test account starts with, dated relative to `now`. */
export function sampleItems(account: TestAccount, now: number) {
  const inventory: InventoryItem[] = account.inventory.map(({ c, quantity, daysAgo, foil }) => ({
    ...c,
    key: keyOf(c, foil),
    foil,
    quantity,
    addedAt: now - daysAgo * DAY,
  }));
  const wishlist: WishlistItem[] = account.wishlist.map(({ c, daysAgo, foil }) => ({
    ...c,
    key: keyOf(c, foil),
    foil,
    quantity: 1,
    addedAt: now - daysAgo * DAY,
  }));
  return { inventory, wishlist };
}
