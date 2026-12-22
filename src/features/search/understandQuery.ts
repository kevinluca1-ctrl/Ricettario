// Reads the search text for what the user means, not only for words to find: "vegan italian
// under 30 min" is a diet, a cuisine and a time limit. Each understood part becomes an
// intent (shown as a removable chip) and leaves the text; the rest is searched as words.
// Only things that are safe to read are taken: diets, cuisines, courses, time limits,
// favourites and "with photo". An ingredient is never taken, it stays a word.
import { fold, wordMatch, wordsOf } from './text';

export type VocabularyEntry = {
  id: string;
  /** The name in the UI language, for the chip. */
  label: string;
  /** Every name it may be typed as, in all languages. */
  names: readonly string[];
};

export type Vocabulary = {
  cuisines: readonly VocabularyEntry[];
  courses: readonly VocabularyEntry[];
  diets: readonly VocabularyEntry[];
};

export type QueryIntent =
  | { kind: 'cuisine' | 'course' | 'diet'; id: string; label: string }
  | { kind: 'time'; maxMinutes: number }
  | { kind: 'favorite' }
  | { kind: 'photo' };

/** Stable key of an intent, to remember a chip the user removed. */
export function intentKey(intent: QueryIntent): string {
  switch (intent.kind) {
    case 'time':
      return 'time';
    case 'favorite':
    case 'photo':
      return intent.kind;
    default:
      return `${intent.kind}:${intent.id}`;
  }
}

const QUICK_WORDS = new Set(['schnell', 'quick', 'fast', 'veloce', 'rapido', 'rapida', 'fix']);
const FAVORITE_WORDS = new Set([
  'favorite',
  'favorites',
  'favourite',
  'favourites',
  'favorit',
  'favoriten',
  'lieblingsrezept',
  'lieblingsrezepte',
  'lieblings',
  'preferiti',
  'preferite',
  'preferito',
  'preferita',
]);
const PHOTO_PHRASES: readonly (readonly string[])[] = [
  ['with', 'photo'],
  ['with', 'photos'],
  ['with', 'picture'],
  ['with', 'image'],
  ['mit', 'foto'],
  ['mit', 'fotos'],
  ['mit', 'bild'],
  ['con', 'foto'],
  ['con', 'immagine'],
];

/** "under 30 min", "< 45", "bis 1 Stunde", "entro 20 minuti", "in 30 min". */
const TIME_PATTERN =
  /(?:(<=?|≤|bis|unter|under|max\.?|maximal|höchstens|hochstens|weniger als|less than|below|entro|meno di|sotto|fino a|in)\s*(\d{1,3})\s*(h|std\.?|stunden?|stunde|hours?|ore|ora|min\w*|m|')?|\b(\d{1,3})\s*(min\w*|minuten|minuti|')(?!\w))/giu;

function minutesFrom(amount: number, unit: string | undefined): number {
  const u = (unit ?? '').toLowerCase();
  return /^(h|std|stunde|stunden|hour|hours|ora|ore)/.test(u) ? amount * 60 : amount;
}

type Taken = { intent: QueryIntent; from: number; to: number };

/** Time limits written out in the text; the matched part is cut out. */
function takeTime(text: string): { maxMinutes: number; rest: string } | null {
  TIME_PATTERN.lastIndex = 0;
  const found = TIME_PATTERN.exec(text);
  if (!found) return null;
  const prefix = found[1];
  const amount = Number(found[2] ?? found[4]);
  const unit = found[3] ?? found[5];
  // A bare "in 5" is not a time; "30 min" and "under 30" are.
  if (prefix === 'in' && !unit) return null;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rest = `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}`;
  return { maxMinutes: minutesFrom(amount, unit), rest };
}

function sequenceAt(words: readonly string[], at: number, name: readonly string[]): boolean {
  if (name.length === 0 || at + name.length > words.length) return false;
  return name.every((part, offset) => {
    const typed = words[at + offset] ?? '';
    return name.length === 1 && part.length >= 4 ? wordMatch(typed, part) >= 0.85 : typed === part;
  });
}

/**
 * The intents in a search text and the words left to search. `dismissed` holds the keys of
 * chips the user removed: their words stay in the text.
 */
export function understandQuery(
  query: string,
  vocabulary: Vocabulary,
  dismissed: ReadonlySet<string> = new Set(),
): { intents: QueryIntent[]; rest: string } {
  const intents: QueryIntent[] = [];
  let text = query;

  const time = takeTime(text);
  if (time && !dismissed.has('time')) {
    intents.push({ kind: 'time', maxMinutes: time.maxMinutes });
    text = time.rest;
  }

  const words = fold(text).split(' ').filter(Boolean);
  const taken: Taken[] = [];
  const used = new Set<number>();
  const take = (intent: QueryIntent, from: number, length: number) => {
    if (dismissed.has(intentKey(intent))) return;
    if (taken.some((item) => intentKey(item.intent) === intentKey(intent))) return;
    for (let i = from; i < from + length; i++) used.add(i);
    taken.push({ intent, from, to: from + length });
  };

  words.forEach((word, index) => {
    if (QUICK_WORDS.has(word) && !time) {
      take({ kind: 'time', maxMinutes: 30 }, index, 1);
    }
    if (FAVORITE_WORDS.has(word)) take({ kind: 'favorite' }, index, 1);
  });
  for (const phrase of PHOTO_PHRASES) {
    for (let i = 0; i + phrase.length <= words.length; i++) {
      if (phrase.every((part, offset) => words[i + offset] === part)) {
        take({ kind: 'photo' }, i, phrase.length);
      }
    }
  }
  const groups: readonly ['diet' | 'cuisine' | 'course', readonly VocabularyEntry[]][] = [
    ['diet', vocabulary.diets],
    ['cuisine', vocabulary.cuisines],
    ['course', vocabulary.courses],
  ];
  for (const [kind, entries] of groups) {
    for (let at = 0; at < words.length; at++) {
      if (used.has(at)) continue;
      for (const entry of entries) {
        const hit = entry.names
          .map((name) => wordsOf(name))
          .filter((name) => name.length > 0 && !name.some((_, k) => used.has(at + k)))
          .sort((a, b) => b.length - a.length)
          .find((name) => sequenceAt(words, at, name));
        if (hit) {
          take({ kind, id: entry.id, label: entry.label }, at, hit.length);
          break;
        }
      }
    }
  }

  const intentsFromWords = taken.map((item) => item.intent);
  // The time chip from text comes first; quick words may add one when there is none.
  const all = [...intents, ...intentsFromWords];
  const rest = words.filter((_, index) => !used.has(index)).join(' ');
  return { intents: all, rest };
}

/** The label of a time chip's limit, e.g. "30 min" or "1 h 30 min". */
export function limitParts(maxMinutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(maxMinutes / 60), minutes: maxMinutes % 60 };
}
