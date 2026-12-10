// Card data and images from the official Grand Archive card database (https://api.gatcg.com).
// When our server is configured (EXPO_PUBLIC_API_URL), both come from its faster copy
// (server/src/catalog.ts), with the official API as the fallback.

export const API_BASE = 'https://api.gatcg.com';
/** Our server (EXPO_PUBLIC_API_URL), when configured. */
export const SERVER = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || undefined;

export type CardSet = {
  name: string;
  prefix: string;
  language?: string;
  release_date?: string;
};

export type CardEdition = {
  uuid: string;
  card_id: string;
  collector_number: string;
  rarity: number;
  illustrator: string | null;
  flavor: string | null;
  effect_raw: string | null;
  image: string;
  slug: string;
  is_default?: boolean;
  set: CardSet;
};

export type Card = {
  uuid: string;
  slug: string;
  name: string;
  types: string[];
  subtypes: string[];
  classes: string[];
  element: string;
  elements?: string[];
  cost_memory: number | null;
  cost_reserve: number | null;
  level: number | null;
  life: number | null;
  power: number | null;
  durability: number | null;
  speed: boolean | string | null;
  effect_raw: string | null;
  flavor: string | null;
  default_edition?: string;
  editions: CardEdition[];
};

export const RARITY: Record<number, { code: string; label: string }> = {
  1: { code: 'C', label: 'Common' },
  2: { code: 'U', label: 'Uncommon' },
  3: { code: 'R', label: 'Rare' },
  4: { code: 'SR', label: 'Super Rare' },
  5: { code: 'UR', label: 'Ultra Rare' },
  6: { code: 'PR', label: 'Promo' },
  7: { code: 'CSR', label: 'Collector Super Rare' },
  8: { code: 'CUR', label: 'Collector Ultra Rare' },
  9: { code: 'CPR', label: 'Collector Promo Rare' },
};

/** The official image, full size (500×700 JPEG, 90–520 KB). */
export function originalImageUrl(path: string): string {
  return path.startsWith('http') ? path : `${API_BASE}${path}`;
}

/**
 * An edition image: from our server as WebP (`thumb` 160 px wide, ~10 KB; `full` 500 px),
 * or the official original when there is no server. Pair with originalImageUrl as a fallback.
 */
export function imageUrl(path: string, size: 'thumb' | 'full' = 'full'): string {
  const m = /^\/cards\/images\/([A-Za-z0-9]+)\.jpg$/.exec(path);
  if (SERVER && m) return `${SERVER}/images/${m[1]}.webp?w=${size === 'thumb' ? 160 : 500}`;
  return originalImageUrl(path);
}

async function getCard(base: string, slug: string): Promise<Card> {
  const res = await fetch(`${base}/cards/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return (await res.json()) as Card;
}

const cache = new Map<string, Promise<Card>>();

export function fetchCard(slug: string): Promise<Card> {
  let p = cache.get(slug);
  if (!p) {
    p = SERVER ? getCard(SERVER, slug).catch(() => getCard(API_BASE, slug)) : getCard(API_BASE, slug);
    p.catch(() => cache.delete(slug));
    cache.set(slug, p);
  }
  return p;
}
