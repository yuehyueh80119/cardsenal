// Matches OCR output from a photo of a physical card against the card name index.
// Pure TypeScript with no React Native imports, so it can be unit-tested in Node.

export type IndexEntry = {
  /** card name */
  n: string;
  /** card slug (used for the API detail lookup) */
  s: string;
  /** editions: [setPrefix, collectorNumber, editionUuid, rarity, foilOnly?, noFoil?, special foil name?] (see scripts/build-card-index.mjs) */
  e: [string, string, string, number, (0 | 1)?, (0 | 1)?, string?][];
  /** default edition uuid */
  d: string;
  /** types, e.g. ['ALLY'] */
  t: string[];
  /** element, e.g. 'FIRE' */
  el: string;
  /** classes, e.g. ['TAMER'] */
  cl: string[];
  /** cost: number + M (memory) or R (reserve), e.g. '4R'; empty if none */
  co: string;
};

/** One OCR line with an optional vertical position (0 = top of the photo, 1 = bottom). */
export type OcrLine = { text: string; y?: number };

export type MatchCandidate = {
  name: string;
  slug: string;
  /** 0..1 similarity between the OCR text and the card name */
  score: number;
  /** the OCR text that matched */
  matchedText: string;
  /** edition uuid when a set code + collector number was also read off the card */
  editionUuid?: string;
  /** printed set + collector number of that edition, e.g. "DOA Alter 242" */
  editionLabel?: string;
  /**
   * Set + number read off the footer when none of the card's editions has that number, e.g.
   * "P26 078" for a promo the card data doesn't list yet, or only its collector rarity ("CPR")
   * when the set and number couldn't be read.
   */
  unknownEdition?: string;
};

export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Levenshtein distance with an early exit once it exceeds `max`. */
function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length);
  if (len === 0) return 0;
  const max = Math.ceil(len * 0.5);
  const d = levenshtein(a, b, max);
  return d > max ? 0 : 1 - d / len;
}

/** How many of each character (a–z, 0–9, apostrophe, space) a normalized string has. */
function charCounts(norm: string): Uint8Array {
  const counts = new Uint8Array(38);
  for (let i = 0; i < norm.length; i++) {
    const c = norm.charCodeAt(i);
    const k = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : c === 39 ? 36 : 37;
    if (counts[k] < 255) counts[k]++;
  }
  return counts;
}

/**
 * A lower bound on the edit distance from character counts alone: every character one string has
 * more of than the other needs its own edit. Much cheaper than levenshtein, so it rules out most
 * names first (matching is ~5x slower on the phone's JavaScript engine than in Node).
 */
function countDistance(a: Uint8Array, b: Uint8Array): number {
  let extraA = 0;
  let extraB = 0;
  for (let k = 0; k < 38; k++) {
    const d = a[k] - b[k];
    if (d > 0) extraA += d;
    else extraB -= d;
  }
  return extraA > extraB ? extraA : extraB;
}

type Prepared = { entry: IndexEntry; norm: string; counts: Uint8Array };
let prepared: { source: IndexEntry[]; items: Prepared[] } | null = null;

function prepare(index: IndexEntry[]): Prepared[] {
  if (prepared?.source !== index) {
    prepared = {
      source: index,
      items: index.map((entry) => {
        const norm = normalize(entry.n);
        return { entry, norm, counts: charCounts(norm) };
      }),
    };
  }
  return prepared.items;
}

/**
 * Builds the strings worth comparing to card names: every OCR line, plus each
 * line joined with the next one (long names such as "Lorraine, Arclight Saber"
 * can wrap onto two lines).
 */
function candidateTexts(lines: OcrLine[]): { text: string; norm: string; y?: number }[] {
  const out: { text: string; norm: string; y?: number }[] = [];
  const clean = lines
    .map((l) => ({ ...l, norm: normalize(l.text) }))
    .filter((l) => l.norm.replace(/[^a-z]/g, '').length >= 3);
  clean.forEach((l, i) => {
    out.push({ text: l.text, norm: l.norm, y: l.y });
    const next = clean[i + 1];
    if (next) out.push({ text: `${l.text} ${next.text}`, norm: `${l.norm} ${next.norm}`, y: l.y });
  });
  return out;
}

// Letters OCR commonly returns in place of digits in small print.
const DIGIT_LOOKALIKES: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', A: '4', S: '5', G: '6', T: '7', B: '8' };

// Rarity codes printed after the collector number, with their index value (see RARITY in api.ts).
// Longest first, so "CSR" isn't read as "C".
const RARITY_CODES: [string, number][] = [
  ['CSR', 7],
  ['CUR', 8],
  ['CPR', 9],
  ['SR', 4],
  ['UR', 5],
  ['PR', 6],
  ['C', 1],
  ['U', 2],
  ['R', 3],
];

const COLLECTOR = new Set([7, 8, 9]);

/** Set names compared with look-alike letters folded: "ALC 1st" is often read as "ALC Ist". */
const loose = (s: string) => s.replace(/[IL]/g, '1').replace(/[OQ]/g, '0');

/** The rarity code at the start of `text` (letters and digits only), if any. */
function rarityAt(text: string): number | undefined {
  return RARITY_CODES.find(([code]) => text.startsWith(code))?.[1];
}

/**
 * A collector number read off the footer. `line` is the whole line and `after` what follows
 * the three digits (letters and digits only), where a variant letter ("044A") and the rarity
 * ("EN-016 CSR") are printed.
 */
type CollectorCode = { line: string; number: string; after: string };

/**
 * Finds collector numbers in the card footer, which is printed like
 * "DOA Alter • EN-242 U" or "PRD • EN-010 R". Each hit keeps its whole line
 * (letters and digits only) so the set name can be checked against it.
 * After "EN-" (often misread as "E-"), letters that look like digits are
 * converted back, e.g. "E-2A2" → 242.
 */
export function findCollectorCodes(lines: OcrLine[]): CollectorCode[] {
  const out: CollectorCode[] = [];
  const add = (line: string, number: string, after: string) => {
    if (!out.some((c) => c.line === line && c.number === number && c.after === after)) out.push({ line, number, after });
  };
  for (const l of lines) {
    const upper = l.text.toUpperCase();
    const compact = upper.replace(/[^A-Z0-9]/g, '');
    const after = (m: RegExpMatchArray) => upper.slice(m.index! + m[0].length).replace(/[^A-Z0-9]/g, '');
    for (const m of upper.matchAll(/(?:^|[^0-9])(\d{3})(?![0-9])/g)) add(compact, m[1], after(m));
    for (const m of upper.matchAll(/(?:EN|E|N)\s*[-–—~]\s*([0-9A-Z]{3})(?![0-9])/g)) {
      const digits = [...m[1]].map((ch) => DIGIT_LOOKALIKES[ch] ?? ch).join('');
      if (/^\d{3}$/.test(digits)) add(compact, digits, after(m));
    }
  }
  return out;
}

const digitsDiffer = (a: string, b: string) => [...a].filter((ch, i) => ch !== b[i]).length;

/** "044A" → digits "044" and variant "A"; "038KS" → "038" and "KS". */
function splitNumber(num: string): { digits: string; variant: string } {
  const m = /^(\d+)([A-Z]*)$/i.exec(num);
  return m ? { digits: m[1], variant: m[2].toUpperCase() } : { digits: num, variant: '' };
}

/** How the text after the number fits an edition: its variant letters, then its rarity. */
function readAfter(code: CollectorCode, variant: string, rarity: number) {
  const variantRead = variant !== '' && code.after.startsWith(variant);
  return { variantRead, rarityRead: rarityAt(variantRead ? code.after.slice(variant.length) : code.after) === rarity };
}

/**
 * Picks the edition whose collector number was read and whose set name appears
 * on the same line. With the set name read, one wrong digit is tolerated. When
 * editions share a set and number, the variant letter ("044A") and then the
 * rarity read after the number (e.g. a common and its CSR) decide.
 */
function findEdition(entry: IndexEntry, codes: CollectorCode[], setLines: string[] = []): string | undefined {
  let best: { uuid: string; score: number; setRead: boolean } | undefined;
  for (const [prefix, num, uuid, rarity, foilOnly] of entry.e) {
    const p = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const { digits, variant } = splitNumber(num);
    for (const code of codes) {
      const diff = digits.length === code.number.length ? digitsDiffer(code.number, digits) : 9;
      // The set name is usually on the number's line, but OCR sometimes splits "ALC Alter" from
      // "EN-089": a short line that is just the set name counts too.
      const lp = loose(p);
      const prefixLen =
        p && (loose(code.line).includes(lp) || setLines.some((l) => loose(l).startsWith(lp) && l.length <= p.length + 2)) ? p.length : 0;
      if (diff > 1 || (diff === 1 && prefixLen === 0)) continue;
      const { variantRead, rarityRead } = readAfter(code, variant, rarity);
      // CSR / CUR / CPR read after the number (or after a variant letter, "013A CSR") only fits a
      // collector edition, whatever set name was read.
      const collectorRead = [code.after, code.after.slice(1)].some((t) => COLLECTOR.has(rarityAt(t) ?? 0));
      if (collectorRead && !COLLECTOR.has(rarity)) continue;
      // Longer set name matched wins ("DOA Alter" over "DOA"), then an exact number, then the
      // variant letter (a variant whose letter wasn't read loses to the plain edition), then rarity.
      // Editions that print the same text as a foil-only twin default to the nonfoil one; the user
      // switches the finish if theirs is a foil.
      const score =
        prefixLen * 2 +
        (diff === 0 ? 1 : 0) +
        (variant ? (variantRead ? 0.75 : -0.75) : 0) +
        (rarityRead ? 0.5 : 0) -
        (foilOnly ? 0.1 : 0);
      if (!best || score > best.score) best = { uuid, score, setRead: prefixLen > 0 };
    }
  }
  if (!best) return undefined;
  if (best.setRead) return best.uuid;
  // Set name unreadable: only trust the number if it identifies a single edition,
  // narrowed by the variant letter and rarity when they were read.
  const sameNumber = entry.e.filter(([, num]) => codes.some((c) => c.number === splitNumber(num).digits));
  if (sameNumber.length === 1) return sameNumber[0][2];
  const narrowed = sameNumber.filter(([, num, , rarity]) => {
    const { digits, variant } = splitNumber(num);
    return codes.some((c) => {
      if (c.number !== digits) return false;
      const { variantRead, rarityRead } = readAfter(c, variant, rarity);
      return (variant === '' || variantRead) && rarityRead;
    });
  });
  if (narrowed.length === 1) return narrowed[0][2];
  // A nonfoil edition and its foil-only twin from the same set print the same text: take the nonfoil.
  const nonfoil = narrowed.filter((e) => !e[4]);
  return nonfoil.length === 1 && narrowed.every((e) => e[0] === nonfoil[0][0]) ? nonfoil[0][2] : undefined;
}

let setNames: { source: IndexEntry[]; names: { name: string; key: string }[] } | null = null;

/** Every set name in the index, longest first, keyed like a footer line (letters and digits only). */
function knownSets(index: IndexEntry[]) {
  if (setNames?.source !== index) {
    const names = [...new Set(index.flatMap((e) => e.e.map((ed) => ed[0])))].map((name) => ({
      name,
      key: loose(name.toUpperCase().replace(/[^A-Z0-9]/g, '')),
    }));
    setNames = { source: index, names: names.filter((n) => n.key).sort((a, b) => b.key.length - a.key.length) };
  }
  return setNames.names;
}

/**
 * When a footer was read but none of the card's editions has its number (a promo missing from
 * the card data), the set and number as printed, e.g. "P26 078". Only footers with a known set
 * name count, so a stray three-digit number elsewhere on the card isn't reported.
 */
function unknownEdition(entry: IndexEntry, codes: CollectorCode[], index: IndexEntry[]): string | undefined {
  if (codes.some((c) => entry.e.some(([, num]) => splitNumber(num).digits === c.number))) return undefined;
  for (const code of codes) {
    const line = loose(code.line);
    const set = knownSets(index).find((s) => line.includes(s.key));
    if (set) return `${set.name} ${code.number}`;
  }
  return undefined;
}

// Cyrillic letters Apple Vision sometimes returns for Latin capitals in small print ("CРК").
const CYRILLIC_LOOKALIKES: Record<string, string> = { А: 'A', В: 'B', С: 'C', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', Т: 'T', Х: 'X', У: 'Y' };

/**
 * A collector rarity (CSR, CUR or CPR) printed as a word of its own, e.g. the footer
 * "CPR • Illust. Gyool • Regional (3)" of an event promo whose set and number were too small
 * to read. A final R read as K ("CPK") still counts.
 */
export function findCollectorRarity(lines: OcrLine[]): string | undefined {
  for (const l of lines) {
    const latin = [...l.text.toUpperCase()].map((ch) => CYRILLIC_LOOKALIKES[ch] ?? ch).join('');
    for (const word of latin.split(/[^A-Z0-9]+/)) {
      const m = /^C([SUP])[RK]$/.exec(word);
      if (m) return `C${m[1]}R`;
    }
  }
  return undefined;
}

/**
 * Ranks card names by how well they match the OCR text. The name is printed at
 * the top of a Grand Archive card, so lines in the upper part of the photo get a
 * small bonus. Ties go to the card whose classes are printed on the type line.
 */
export function matchCards(lines: OcrLine[], index: IndexEntry[], limit = 5): MatchCandidate[] {
  const items = prepare(index);
  const texts = candidateTexts(lines);
  const codes = findCollectorCodes(lines);
  // Short lines that may be a set name printed apart from its number ("ALC Alter").
  const setLines = lines.map((l) => l.text.toUpperCase().replace(/[^A-Z0-9]/g, '')).filter((l) => l.length >= 3 && l.length <= 14);
  const best = new Map<string, MatchCandidate>();

  for (const t of texts) {
    const counts = charCounts(t.norm);
    for (const { entry, norm, counts: nameCounts } of items) {
      if (Math.abs(norm.length - t.norm.length) > Math.max(4, norm.length * 0.4)) continue;
      // A score of 0.6 allows at most 0.4 × the longer length in edits.
      if (countDistance(counts, nameCounts) > Math.max(norm.length, t.norm.length) * 0.4) continue;
      let score = similarity(t.norm, norm);
      if (score < 0.6) continue;
      if (t.y !== undefined && t.y < 0.35) score += 0.03;
      const prev = best.get(entry.s);
      if (!prev || score > prev.score) {
        best.set(entry.s, { name: entry.n, slug: entry.s, score: Math.min(score, 1), matchedText: t.text });
      }
    }
  }

  // Cards can share a name (e.g. the 18 "Nameless Champion" cards, one per class pair), so equal
  // scores are ordered by how many of the card's classes appear on the type line.
  const words = new Set(lines.flatMap((l) => normalize(l.text).split(' ')));
  const classHits = (slug: string) => {
    const classes = items.find((i) => i.entry.s === slug)!.entry.cl;
    return classes.filter((c) => words.has(c.toLowerCase())).length;
  };
  const ranked = [...best.values()]
    .sort((a, b) => b.score - a.score || classHits(b.slug) - classHits(a.slug))
    .slice(0, limit);

  for (const c of ranked) {
    const entry = items.find((i) => i.entry.s === c.slug)!.entry;
    const ed = entry.e.find((e) => e[2] === findEdition(entry, codes, setLines));
    if (ed) {
      c.editionUuid = ed[2];
      c.editionLabel = `${ed[0]} ${ed[1]}`;
    } else {
      // Without a readable set and number, a collector rarity the card has no edition of still
      // tells us it's an unlisted print (an event promo). Not when one of the card's own numbers
      // was read: then the footer is a listed edition, and "CSR" is "SR" with a stray letter
      // (Icebound Slam, MRC 117 SR).
      const rarityCode = findCollectorRarity(lines);
      const rarity = RARITY_CODES.find(([code]) => code === rarityCode)?.[1];
      const ownNumberRead = codes.some((code) => entry.e.some(([, num]) => splitNumber(num).digits === code.number));
      c.unknownEdition =
        unknownEdition(entry, codes, index) ??
        (rarity && !ownNumberRead && !entry.e.some((e) => e[3] === rarity) ? rarityCode : undefined);
    }
  }
  return ranked;
}

/** Plain-text search for the manual fallback when OCR can't read the card. */
export function searchByName(query: string, index: IndexEntry[], limit = 20): IndexEntry[] {
  const q = normalize(query);
  if (!q) return [];
  const items = prepare(index);
  const starts: IndexEntry[] = [];
  const contains: IndexEntry[] = [];
  for (const { entry, norm } of items) {
    if (norm.startsWith(q)) starts.push(entry);
    else if (norm.includes(q)) contains.push(entry);
  }
  return [...starts, ...contains].slice(0, limit);
}
