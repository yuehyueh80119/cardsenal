// Matches OCR output from a photo of a physical card against the card name index.
// Pure TypeScript with no React Native imports, so it can be unit-tested in Node.

export type IndexEntry = {
  /** card name */
  n: string;
  /** card slug (used for the API detail lookup) */
  s: string;
  /** editions: [setPrefix, collectorNumber, editionUuid, rarity] */
  e: [string, string, string, number][];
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

type Prepared = { entry: IndexEntry; norm: string };
let prepared: { source: IndexEntry[]; items: Prepared[] } | null = null;

function prepare(index: IndexEntry[]): Prepared[] {
  if (prepared?.source !== index) {
    prepared = { source: index, items: index.map((entry) => ({ entry, norm: normalize(entry.n) })) };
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

type CollectorCode = { line: string; number: string };

/**
 * Finds collector numbers in the card footer, which is printed like
 * "DOA Alter • EN-242 U" or "PRD • EN-010 R". Each hit keeps its whole line
 * (letters and digits only) so the set name can be checked against it.
 * After "EN-" (often misread as "E-"), letters that look like digits are
 * converted back, e.g. "E-2A2" → 242.
 */
export function findCollectorCodes(lines: OcrLine[]): CollectorCode[] {
  const out: CollectorCode[] = [];
  const add = (line: string, number: string) => {
    if (!out.some((c) => c.line === line && c.number === number)) out.push({ line, number });
  };
  for (const l of lines) {
    const upper = l.text.toUpperCase();
    const compact = upper.replace(/[^A-Z0-9]/g, '');
    for (const m of upper.matchAll(/(?:^|[^0-9])(\d{3})(?![0-9])/g)) add(compact, m[1]);
    for (const m of upper.matchAll(/(?:EN|E|N)\s*[-–—~]\s*([0-9A-Z]{3})(?![0-9])/g)) {
      const digits = [...m[1]].map((ch) => DIGIT_LOOKALIKES[ch] ?? ch).join('');
      if (/^\d{3}$/.test(digits)) add(compact, digits);
    }
  }
  return out;
}

const digitsDiffer = (a: string, b: string) => [...a].filter((ch, i) => ch !== b[i]).length;

/**
 * Picks the edition whose collector number was read and whose set name appears
 * on the same line. With the set name read, one wrong digit is tolerated.
 */
function findEdition(entry: IndexEntry, codes: CollectorCode[]): string | undefined {
  let best: { uuid: string; score: number } | undefined;
  for (const [prefix, num, uuid] of entry.e) {
    const p = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (const code of codes) {
      const diff = digitsDiffer(code.number, num);
      const prefixLen = p && code.line.includes(p) ? p.length : 0;
      if (diff > 1 || (diff === 1 && prefixLen === 0)) continue;
      // Longer set name matched wins ("DOA Alter" over "DOA"), then an exact number.
      const score = prefixLen * 2 + (diff === 0 ? 1 : 0);
      if (!best || score > best.score) best = { uuid, score };
    }
  }
  if (!best) return undefined;
  if (best.score > 1) return best.uuid;
  // Set name unreadable: only trust the number if it identifies a single edition.
  const sameNumber = entry.e.filter(([, num]) => codes.some((c) => c.number === num));
  return sameNumber.length === 1 ? best.uuid : undefined;
}

/**
 * Ranks card names by how well they match the OCR text. The name is printed at
 * the top of a Grand Archive card, so lines in the upper part of the photo get a
 * small bonus.
 */
export function matchCards(lines: OcrLine[], index: IndexEntry[], limit = 5): MatchCandidate[] {
  const items = prepare(index);
  const texts = candidateTexts(lines);
  const codes = findCollectorCodes(lines);
  const best = new Map<string, MatchCandidate>();

  for (const t of texts) {
    for (const { entry, norm } of items) {
      if (Math.abs(norm.length - t.norm.length) > Math.max(4, norm.length * 0.4)) continue;
      let score = similarity(t.norm, norm);
      if (score < 0.6) continue;
      if (t.y !== undefined && t.y < 0.35) score += 0.03;
      const prev = best.get(entry.s);
      if (!prev || score > prev.score) {
        best.set(entry.s, { name: entry.n, slug: entry.s, score: Math.min(score, 1), matchedText: t.text });
      }
    }
  }

  const ranked = [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);

  for (const c of ranked) {
    const entry = items.find((i) => i.entry.s === c.slug)!.entry;
    const ed = entry.e.find((e) => e[2] === findEdition(entry, codes));
    if (ed) {
      c.editionUuid = ed[2];
      c.editionLabel = `${ed[0]} ${ed[1]}`;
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
