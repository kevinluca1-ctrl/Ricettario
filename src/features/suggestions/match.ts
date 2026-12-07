// Finds known dishes for what the user types in the title (docs/PLAN.md 6.10, F52).
// Pure: the caller passes the candidates from the own archive and the dish dictionary.

/** Where a candidate comes from, in the order of the source ladder. */
export type CandidateSource = 'archive' | 'dictionary' | 'wikidata';

export type Candidate = {
  id: string;
  source: CandidateSource;
  /** Name shown to the user. */
  label: string;
  /** Every name it may be typed as: names in all languages, local name, aliases. */
  names: readonly string[];
};

export type Match = Candidate & { score: number };

const SOURCE_ORDER: Record<CandidateSource, number> = { archive: 0, dictionary: 1, wikidata: 2 };

/**
 * Lower case, no accents, German umlauts and ß folded the way people type them
 * without a German keyboard ("Kaesespaetzle" and "Käsespätzle" both become
 * "kasespatzle"), punctuation as spaces, single spaces.
 */
export function normalizeName(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Edit distance with transpositions (optimal string alignment), stops early above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous2: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (previous2[j - 2] ?? 0) + 1);
      }
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
    previous2 = previous;
    previous = current;
  }
  return previous[b.length] ?? max + 1;
}

/** Typos allowed for a query of this length: none for short words. */
function allowedTypos(length: number): number {
  if (length < 4) return 0;
  return length < 8 ? 1 : 2;
}

/** How well one normalized name fits the normalized query; 0 means not at all. */
export function scoreName(query: string, name: string): number {
  if (!query || !name) return 0;
  if (name === query) return 100;
  if (name.startsWith(query)) return 80;
  if (name.split(' ').some((word) => word.startsWith(query))) return 60;
  if (name.includes(query)) return 40;
  const typos = allowedTypos(query.length);
  if (typos === 0) return 0;
  const whole = editDistance(query, name, typos);
  if (whole <= typos) return 35 - whole * 5;
  // Still typing: compare with the start of the name of the same length.
  const start = editDistance(query, name.slice(0, query.length), typos);
  if (start <= typos) return 25 - start * 5;
  return 0;
}

/**
 * Candidates that fit the typed text, best first: better fit first, then the own
 * archive before the dictionary, then shorter labels. Nothing below two letters.
 */
export function matchDishes(query: string, candidates: readonly Candidate[], limit = 5): Match[] {
  const normalized = normalizeName(query);
  if (normalized.length < 2) return [];
  const matches: Match[] = [];
  for (const candidate of candidates) {
    let score = 0;
    for (const name of candidate.names) {
      score = Math.max(score, scoreName(normalized, normalizeName(name)));
      if (score === 100) break;
    }
    if (score > 0) matches.push({ ...candidate, score });
  }
  return matches
    .sort(
      (a, b) =>
        b.score - a.score ||
        SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] ||
        a.label.length - b.label.length ||
        a.label.localeCompare(b.label),
    )
    .slice(0, limit);
}
