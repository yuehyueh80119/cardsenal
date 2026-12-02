// Client for the official Grand Archive card database API (https://api.gatcg.com).

export const API_BASE = 'https://api.gatcg.com';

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

export function imageUrl(path: string): string {
  return path.startsWith('http') ? path : `${API_BASE}${path}`;
}

const cache = new Map<string, Promise<Card>>();

export function fetchCard(slug: string): Promise<Card> {
  let p = cache.get(slug);
  if (!p) {
    p = fetch(`${API_BASE}/cards/${encodeURIComponent(slug)}`).then(async (res) => {
      if (!res.ok) throw new Error(`API error ${res.status}`);
      return (await res.json()) as Card;
    });
    p.catch(() => cache.delete(slug));
    cache.set(slug, p);
  }
  return p;
}
