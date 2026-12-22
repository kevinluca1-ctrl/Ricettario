// Text matching for search, shared by recipes, settings and the library. Pure and offline.
// Words are folded the way people type them (no accents, umlauts as ae/oe/ue, case ignored),
// then compared with a score: exact, start of a word, plural, end of a compound word
// ("Käse" in "Frischkäse"), inside a word, and a small typo.
import { editDistance, normalizeName } from '@/features/suggestions/match';

export { normalizeName as fold };

/** The folded words of a text, each once. */
export function wordsOf(text: string): string[] {
  const seen = new Set<string>();
  for (const word of normalizeName(text).split(' ')) if (word) seen.add(word);
  return [...seen];
}

/**
 * How well a typed word matches a word of a text, from 0 (not at all) to 1 (the same).
 * Both are folded already. A one-letter query only matches the start of a word.
 */
export function wordMatch(query: string, word: string): number {
  if (!query || !word) return 0;
  if (query === word) return 1;
  if (word.startsWith(query)) return query.length >= 2 ? 0.9 : 0.6;
  if (query.length < 2) return 0;
  // A plural or another short ending the other way round: "eggs" for "egg".
  if (word.length >= 3 && query.startsWith(word) && query.length - word.length <= 2) return 0.85;
  if (query.length >= 4) {
    if (word.endsWith(query)) return 0.7;
    if (word.includes(query)) return 0.5;
    const allowed = query.length >= 8 ? 2 : 1;
    const distance = editDistance(query, word, allowed);
    if (distance <= allowed) return distance === 1 ? 0.6 : 0.45;
    // A typo near the start of a longer word: "carbonra" for "carbonara" is one step, but
    // "carbo" typed with a slip should still find "carbonara".
    const head = word.slice(0, query.length);
    if (head.length === query.length && editDistance(query, head, 1) <= 1) return 0.5;
  }
  return 0;
}

export type Matcher = (query: string, word: string) => number;

/** `wordMatch` that judges each pair once: recipes share most of their words. For one search. */
export function rememberingMatcher(): Matcher {
  const byQuery = new Map<string, Map<string, number>>();
  return (query, word) => {
    let known = byQuery.get(query);
    if (!known) byQuery.set(query, (known = new Map()));
    let score = known.get(word);
    if (score === undefined) known.set(word, (score = wordMatch(query, word)));
    return score;
  };
}

/** The best score of a typed word against any word of a list. */
export function bestMatch(
  query: string,
  words: readonly string[],
  match: Matcher = wordMatch,
): number {
  let best = 0;
  for (const word of words) {
    const score = match(query, word);
    if (score > best) best = score;
    if (best === 1) break;
  }
  return best;
}

/**
 * The score of a typed text against fields of words: every typed word has to be found in
 * one of the fields; each takes the best weighted match. 0 when a word is nowhere.
 */
export function scoreFields(
  queryWords: readonly string[],
  fields: readonly { weight: number; words: readonly string[] }[],
): number {
  if (queryWords.length === 0) return 0;
  let total = 0;
  for (const word of queryWords) {
    let best = 0;
    for (const field of fields) {
      const score = field.weight * bestMatch(word, field.words);
      if (score > best) best = score;
    }
    if (best === 0) return 0;
    total += best;
  }
  return total;
}
