// Phase 3.3: fits a draft into the app (docs/PLAN.md 6.1). Free text from the reader
// becomes the app's own ids: ingredients (so nutrition and diet badges work), cuisine,
// course and tag terms and places. Pure: the caller passes the catalog. What
// cannot be placed with certainty becomes a question; nothing is decided silently.
import type { I18nText, PlaceLevel, TermKind } from '@/db/schema/types';
import { otherTagNames } from '@/db/seed/oldTags';
import type { RecipeInputDraft } from '@/features/recipes/schema';
import { generalFood, isGeneralName, namesFood } from '@/features/ingredients/generalNames';
import { normalizeName } from '@/features/suggestions/match';

import type { DraftRecipe, Uncertainty } from './draft';
import { chooseVariant } from './variantPreference';

export type CatalogIngredient = {
  id: string;
  names: I18nText;
  synonyms: Partial<Record<string, string[]>>;
  /** False for an ingredient the user added. */
  isSeeded?: boolean;
};
export type CatalogTerm = { id: string; kind: TermKind; names: I18nText; isHidden?: boolean };
export type CatalogPlace = {
  id: string;
  parentId: string | null;
  level: PlaceLevel;
  names: I18nText;
  isoCode: string | null;
};

export type Catalog = {
  ingredients: readonly CatalogIngredient[];
  terms: readonly CatalogTerm[];
  places: readonly CatalogPlace[];
};

/** How an ingredient line was placed. */
export type IngredientMatch = {
  index: number;
  /** The id put into the recipe; only set for a sure match. */
  ingredientId: string | null;
  /** exact: a name of the ingredient; partial: part of the line or a compound; none. */
  kind: 'exact' | 'partial' | 'none';
  /** Ingredients to offer, best first (the sure one included). */
  candidates: string[];
  /** The words of the line that name the ingredient, as written ("Speck"). */
  usedText?: string;
  /** Other words of the line (adjectives, size, state): they go to the preparation. */
  modifiers?: string[];
  /** Other likely variants, kept as "or ..." on the line. */
  alternatives?: string[];
};

/** What the review asks; built from the mapping and the reader's own uncertainties. */
export type ImportQuestion =
  | { kind: 'reader'; uncertainty: Uncertainty }
  | { kind: 'ingredient'; index: number; name: string; candidates: string[] }
  | { kind: 'servings' };

export type MappedDraft = {
  /** Values for the normal recipe form; the user still confirms and saves. */
  recipe: RecipeInputDraft;
  ingredients: IngredientMatch[];
  questions: ImportQuestion[];
  /** The origin is never a fact from the source: the form shows it as a suggestion. */
  suggested: { placeId: string | null };
  /** Words from the source the app has no term for, shown as hints next to the fields. */
  unplaced: { cuisine: string | null; course: string | null; tags: string[] };
};

// ---------- Ingredients ----------

/** Words that describe size, freshness or cut, not the ingredient (normalized forms). */
const DESCRIPTIVE = new Set(
  [
    'gross grosse grosser grosses klein kleine kleiner mittelgross mittelgrosse frisch frische',
    'frischer frisches fein feine gehackt gerieben getrocknet weich kalt warm bio unbehandelt',
    'large medium small big fresh freshly ground chopped finely plump dried ripe whole',
    'grande grandi piccolo piccola piccoli piccole medio media medie medi fresco fresca',
    'freschi fresche maturo matura tritato tritata secco secca intero intera',
    'dop igp doc docg stg unsalted ungesalzen',
    'di d del della dei delle of the a an und and e ed oder or',
    'cheese kase formaggio',
  ]
    .join(' ')
    .split(' '),
);

/** Words that only join or name the kind of food: dropped, not worth a preparation note. */
const LINK_WORDS = new Set(
  'di d del della dei delle of the a an und and e ed oder or cheese kase formaggio'.split(' '),
);

/** Singular guesses: German, Italian and English plural endings. */
export function wordForms(word: string): string[] {
  const forms = new Set([word]);
  // Two letters at least: "eier" -> "ei".
  const add = (form: string) => {
    if (form.length >= 2) forms.add(form);
  };
  for (const ending of ['en', 'n', 'er', 'e', 's', 'es']) {
    if (word.endsWith(ending)) add(word.slice(0, -ending.length));
  }
  if (word.endsWith('ies')) add(`${word.slice(0, -3)}y`);
  const stem = word.slice(0, -1);
  if (word.endsWith('i')) {
    add(`${stem}o`);
    add(`${stem}e`);
  }
  if (word.endsWith('e')) add(`${stem}a`);
  if (word.endsWith('a')) add(`${stem}o`);
  return [...forms];
}

export type IngredientIndex = {
  /** Whole names: "pecorino romano" -> pecorino_romano. */
  names: Map<string, string[]>;
  /** Words of short names: "pecorino" -> every pecorino, shortest name first. */
  words: Map<string, string[]>;
  /** id -> language -> normalized names and synonyms in that language. */
  perLanguage: Map<string, Map<string, Set<string>>>;
  /** id -> normalized primary names (not synonyms), any language. */
  primary: Map<string, Set<string>>;
};

function push(map: Map<string, string[]>, key: string, id: string) {
  const ids = map.get(key) ?? [];
  if (!ids.includes(id)) ids.push(id);
  map.set(key, ids);
}

export function indexIngredients(all: readonly CatalogIngredient[]): IngredientIndex {
  const index: IngredientIndex = {
    names: new Map(),
    words: new Map(),
    perLanguage: new Map(),
    primary: new Map(),
  };
  const add = (
    name: string | undefined,
    id: string,
    language: string,
    isPrimary: boolean,
    byWord: boolean,
  ) => {
    if (!name) return;
    const key = normalizeName(name);
    if (!key) return;
    const byLanguage = index.perLanguage.get(id) ?? new Map<string, Set<string>>();
    byLanguage.set(language, (byLanguage.get(language) ?? new Set<string>()).add(key));
    index.perLanguage.set(id, byLanguage);
    if (isPrimary) index.primary.set(id, (index.primary.get(id) ?? new Set<string>()).add(key));
    // "Flour" is no part of "rice flour": `generalFood` finds it, on its own only.
    if (!(byWord && isGeneralName(key))) push(index.names, key, id);
    const words = key.split(' ');
    if (byWord && words.length > 1 && words.length <= 3) {
      for (const word of words) if (word.length >= 4) push(index.words, word, id);
    }
  };
  for (const ingredient of all) {
    // The user's own ingredients are found by their whole name, never by one word of it.
    const byWord = ingredient.isSeeded !== false;
    for (const [language, name] of Object.entries(ingredient.names)) {
      add(name, ingredient.id, language, true, byWord);
    }
    for (const [language, list] of Object.entries(ingredient.synonyms)) {
      for (const synonym of list ?? []) add(synonym, ingredient.id, language, false, byWord);
    }
  }
  return index;
}

/** Every way to write the words with singular guesses, at most a few dozen. */
function phraseForms(words: readonly string[]): string[] {
  let phrases: string[] = [''];
  for (const word of words) {
    const next: string[] = [];
    for (const phrase of phrases) {
      for (const form of wordForms(word)) next.push(phrase ? `${phrase} ${form}` : form);
    }
    phrases = next.slice(0, 64);
  }
  return phrases;
}

/** Ids of the first phrase form the index knows, with that phrase. */
function lookupPhrase(
  index: IngredientIndex,
  words: readonly string[],
): { ids: string[]; phrase: string } {
  for (const phrase of phraseForms(words)) {
    const ids = index.names.get(phrase);
    if (ids) return { ids, phrase };
  }
  return { ids: [], phrase: '' };
}

function lookup(index: IngredientIndex, words: readonly string[]): string[] {
  return lookupPhrase(index, words).ids;
}

/** "Speck" is bacon in German and a South Tyrolean ham elsewhere: the recipe's language decides. */
function narrow(index: IngredientIndex, ids: string[], phrase: string, language: string) {
  if (ids.length < 2) return ids;
  const own = ids.filter((id) => index.perLanguage.get(id)?.get(language)?.has(phrase));
  return own.length > 0 ? own : ids;
}

/** "weizenmehl" ends with "mehl", "knoblauchzehen" starts with "knoblauch". */
function compoundParts(index: IngredientIndex, word: string): string[] {
  if (word.length < 7) return [];
  for (let cut = 3; cut <= word.length - 4; cut++) {
    const tail = lookup(index, [word.slice(cut)]);
    if (tail.length) return tail;
  }
  for (let cut = word.length - 3; cut >= 4; cut--) {
    const head = index.names.get(word.slice(0, cut));
    if (head) return head;
  }
  return [];
}

/** Short German adjectives, as they stand in a preparation; longer ones are known by their end. */
const GERMAN_ADJECTIVES = [
  'braun dick dünn fein fest frisch ganz glatt grob groß grün halb hart hell jung kalt klein kurz',
  'lang leicht mager mild neutral reif scharf schwarz stark süß warm weich weiß zart',
]
  .join(' ')
  .split(' ');
/** Not "en": "geschnitten" is a whole word. */
const GERMAN_ENDINGS = ['er', 'es', 'em', 'e'];
/** "gehackt", "durchwachsen", "blättrig", "handelsüblich", "essbar", "kernlos" */
const LONG_ADJECTIVE = /(?:[^aeiou]t|en|ig|lich|isch|bar|los|sam|haft|arm|reich)$/;

/**
 * A word that goes behind the comma, with every letter it has. Only a German adjective loses its
 * ending there ("durchwachsener Speck": "Speck, durchwachsen"), and only when what is left is a
 * known form: the same rule on other words made "juic" of "juice".
 */
function baseModifier(token: string, language: string): string {
  const lower = token.length > 1 && token === token.toUpperCase() ? token : token.toLowerCase();
  if (language !== 'de' || lower !== token || !/^\p{Ll}/u.test(token)) return lower;
  for (const ending of GERMAN_ENDINGS) {
    if (!token.endsWith(ending)) continue;
    const stem = token.slice(0, -ending.length);
    if (stem.length < 4) continue;
    // "mittelgroß", "lauwarm": the end of the word is the adjective.
    if (GERMAN_ADJECTIVES.some((adjective) => stem.endsWith(adjective))) return stem;
    if (stem.length >= 6 && LONG_ADJECTIVE.test(stem)) return stem;
  }
  return token;
}

type Token = { text: string; word: string };

/**
 * A name of the list that holds one of the words left out below: "farina di mandorle", "cream
 * cheese", "dried figs". It is asked for as it is written, the longest first: without the word the
 * rest is another food (cream cheese is no cream).
 */
function writtenName(
  index: IngredientIndex,
  tokens: readonly Token[],
  language: string,
): { id: string; run: readonly Token[] } | null {
  for (let size = Math.min(tokens.length, 6); size >= 2; size--) {
    for (let start = 0; start + size <= tokens.length; start++) {
      const run = tokens.slice(start, start + size);
      if (!run.some((token) => DESCRIPTIVE.has(token.word))) continue;
      const hit = lookupPhrase(
        index,
        run.map((token) => token.word),
      );
      const [id, other] = narrow(index, hit.ids, hit.phrase, language);
      if (id && !other) return { id, run };
    }
  }
  return null;
}

function tokensOf(name: string): Token[] {
  return name
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((text) => ({ text, word: normalizeName(text) }))
    .filter((token) => token.word !== '');
}

/** The one food that has exactly this name, no word more or less; null when there is none. */
export function foodNamed(index: IngredientIndex, name: string, language: string): string | null {
  const words = tokensOf(name).map((token) => token.word);
  const hit = lookupPhrase(index, words);
  const [id, other] = narrow(index, hit.ids, hit.phrase, language);
  return id && !other ? id : null;
}

/**
 * Places an ingredient line. A line is placed when its name words contain exactly one
 * library ingredient; the other words (adjectives, size, state) are returned as
 * `modifiers` for the preparation. A family word ("Pecorino") is placed on the variant
 * the dish points to (`dishText`), with the other likely variant as an alternative.
 * Several unrelated candidates stay a question; no match leaves the line as written.
 */
export function matchIngredientName(
  index: IngredientIndex,
  name: string,
  dishText = '',
  language: string = 'en',
): Omit<IngredientMatch, 'index'> {
  const tokens = tokensOf(name);
  const named = tokens.filter((token) => !DESCRIPTIVE.has(token.word));
  const words = named.map((token) => token.word);
  const describe = (used: readonly Token[]) => {
    const usedSet = new Set(used);
    return {
      usedText: used.map((token) => token.text).join(' '),
      modifiers: tokens
        .filter((token) => !usedSet.has(token) && !LINK_WORDS.has(token.word))
        .map((token) => baseModifier(token.text, language)),
    };
  };
  if (words.length === 0) return { ingredientId: null, kind: 'none', candidates: [] };

  const general = generalFood(tokens.map((token) => token.word));
  if (general && index.perLanguage.has(general)) {
    const used = tokens.filter((token) => namesFood(token.word));
    return { ingredientId: general, kind: 'exact', candidates: [general], ...describe(used) };
  }

  const written = writtenName(index, tokens, language);
  if (written) {
    const { id, run } = written;
    return { ingredientId: id, kind: 'exact', candidates: [id], ...describe(run) };
  }

  const hit = lookupPhrase(index, words.length <= 4 ? words : words.slice(0, 4));
  const exact = narrow(index, hit.ids, hit.phrase, language);
  // A longer synonym ("Streaky bacon") swallows its adjective: place it by the plain name
  // below when that gives the same ingredient, so the adjective reaches the preparation.
  const synonymHit =
    exact.length === 1 && words.length > 1 && !index.primary.get(exact[0] ?? '')?.has(hit.phrase)
      ? exact[0]
      : undefined;
  if (exact.length === 1 && exact[0] && !synonymHit) {
    return { ingredientId: exact[0], kind: 'exact', candidates: exact, ...describe(named) };
  }
  if (exact.length > 1)
    return { ingredientId: null, kind: 'partial', candidates: exact.slice(0, 4) };

  // Longest run of words first: "pecorino romano dop" finds "pecorino romano".
  const found: string[] = [];
  let run: Token[] = [];
  for (let size = Math.min(words.length - 1, 3); size >= 1 && found.length === 0; size--) {
    for (let start = 0; start + size <= words.length; start++) {
      const looked = lookupPhrase(index, words.slice(start, start + size));
      const ids = narrow(index, looked.ids, looked.phrase, language);
      for (const id of ids) {
        if (!found.includes(id)) found.push(id);
      }
      if (ids.length > 0 && run.length === 0) run = named.slice(start, start + size);
    }
  }
  if (synonymHit && !(found.length === 1 && found[0] === synonymHit)) {
    return {
      ingredientId: synonymHit,
      kind: 'exact',
      candidates: [synonymHit],
      ...describe(named),
    };
  }
  if (found.length === 1 && found[0]) {
    return { ingredientId: found[0], kind: 'exact', candidates: found, ...describe(run) };
  }
  if (found.length > 1) {
    return { ingredientId: null, kind: 'partial', candidates: found.slice(0, 4) };
  }

  for (const word of words) {
    for (const id of compoundParts(index, word)) if (!found.includes(id)) found.push(id);
  }
  if (found.length > 0)
    return { ingredientId: null, kind: 'partial', candidates: found.slice(0, 4) };

  // "pecorino cheese": a word of a longer name, every such ingredient is offered.
  const family: string[] = [];
  let familyToken: Token | null = null;
  for (const token of named) {
    for (const form of wordForms(token.word)) {
      for (const id of index.words.get(form) ?? []) {
        if (!family.includes(id)) family.push(id);
        familyToken ??= token;
      }
    }
  }
  if (familyToken && named.length > 0) {
    const choice = chooseVariant(familyToken.word, dishText, new Set(family.length ? family : []));
    if (choice) {
      return {
        ingredientId: choice.id,
        kind: 'exact',
        candidates: [choice.id, ...choice.alternatives],
        alternatives: choice.alternatives,
        ...describe([familyToken]),
      };
    }
  }
  // "Mehl": the compounds that end in it ("Weizenmehl Type 405", "Roggenmehl").
  for (const word of words.filter((item) => item.length >= 4)) {
    for (const [key, ids] of index.names) {
      const first = key.split(' ')[0] ?? '';
      if (first.length > word.length && first.endsWith(word)) {
        for (const id of ids) if (!family.includes(id)) family.push(id);
      }
    }
  }
  const offered = [...new Set([...family])];
  return offered.length
    ? { ingredientId: null, kind: 'partial', candidates: offered.slice(0, 4) }
    : { ingredientId: null, kind: 'none', candidates: [] };
}

// ---------- Terms ----------

/** Site words for courses that are no term name ("Primi piatti", "Backen", "Main dish"). */
const COURSE_WORDS: Readonly<Record<string, string>> = {
  'first course': 'first_course',
  'first courses': 'first_course',
  'pasta course': 'first_course',
  'primo piatto': 'first_course',
  'erster gang': 'first_course',
  'second course': 'main_course',
  'secondo piatto': 'main_course',
  'main meal': 'main_course',
  'main entree': 'main_course',
  'zweiter gang': 'main_course',
  antipasto: 'starter',
  starter: 'starter',
  'side dishes': 'side_dish',
  contorno: 'side_dish',
  'piatto unico': 'one_dish_meal',
  eintopf: 'one_dish_meal',
  'primi piatti': 'first_course',
  primi: 'first_course',
  'secondi piatti': 'main_course',
  secondi: 'main_course',
  secondo: 'main_course',
  antipasti: 'starter',
  contorni: 'side_dish',
  dolci: 'dessert',
  dolce: 'dessert',
  dessert: 'dessert',
  nachspeise: 'dessert',
  nachtisch: 'dessert',
  desserts: 'dessert',
  hauptspeise: 'main_course',
  hauptgericht: 'main_course',
  'main course': 'main_course',
  'main dish': 'main_course',
  mains: 'main_course',
  appetizer: 'starter',
  appetizers: 'starter',
  starters: 'starter',
  vorspeise: 'starter',
  vorspeisen: 'starter',
  suppe: 'soup',
  suppen: 'soup',
  soups: 'soup',
  zuppe: 'soup',
  minestre: 'soup',
  salate: 'salad',
  salads: 'salad',
  insalate: 'salad',
  beilage: 'side_dish',
  beilagen: 'side_dish',
  sides: 'side_dish',
  'side dish': 'side_dish',
  backen: 'cake_pastry',
  kuchen: 'cake_pastry',
  torten: 'cake_pastry',
  torte: 'cake_pastry',
  cakes: 'cake_pastry',
  cake: 'cake_pastry',
  baking: 'cake_pastry',
  platzchen: 'cookies',
  kekse: 'cookies',
  biscotti: 'cookies',
  cookies: 'cookies',
  brot: 'bread',
  brotchen: 'bread',
  pane: 'bread',
  bread: 'bread',
  fruhstuck: 'breakfast',
  colazione: 'breakfast',
  breakfast: 'breakfast',
  snacks: 'snack',
  fingerfood: 'snack',
  aperitivo: 'snack',
  sossen: 'sauce',
  sosse: 'sauce',
  saucen: 'sauce',
  sauces: 'sauce',
  salse: 'sauce',
  sughi: 'sauce',
  getranke: 'drink',
  drinks: 'drink',
  bevande: 'drink',
  cocktail: 'drink',
};

/** Same word with another ending: "italienische" / "italienisch", "italiana" / "italian". */
function sameStem(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 5 && long.startsWith(short) && long.length - short.length <= 2;
}

function termNames(term: CatalogTerm): string[] {
  const names = Object.values(term.names).filter((name): name is string => !!name);
  // "First course (pasta, risotto)" is also known as "First course": the explanation in
  // brackets is for the picker, a source never writes it (found on the phone: empty course).
  const plain = names
    .map((name) => name.replace(/\s*\([^)]*\)/g, ''))
    .filter((name) => name.trim() !== '' && !names.includes(name));
  return [...names, ...plain].map(normalizeName);
}

/** First part of the source text ("Dinner, Main course") that names a term of this kind. */
export function matchTerm(
  terms: readonly CatalogTerm[],
  kind: 'cuisine' | 'course',
  text: string | null,
): string | null {
  if (!text) return null;
  const ofKind = terms.filter((term) => term.kind === kind && !term.isHidden);
  for (const part of text.split(/\s*[,;/|]\s*/)) {
    const key = normalizeName(part);
    if (!key) continue;
    const alias = kind === 'course' ? COURSE_WORDS[key] : undefined;
    if (alias) {
      const term = ofKind.find((item) => item.id === `course.${alias}`);
      if (term) return term.id;
    }
    const words = key.split(' ');
    for (const term of ofKind) {
      const names = termNames(term);
      if (names.some((name) => sameStem(name, key))) return term.id;
      // "Cucina tipica italiana": a cuisine named by one of its words.
      if (kind === 'cuisine' && names.some((name) => words.some((word) => sameStem(name, word)))) {
        return term.id;
      }
    }
  }
  return null;
}

/** Tags and equipment only when the app has the same word; site keywords are mostly search words. */
function matchLabels(
  terms: readonly CatalogTerm[],
  kind: 'tag' | 'appliance',
  tags: readonly string[],
) {
  const ids: string[] = [];
  const unplaced: string[] = [];
  const known = terms.filter((term) => term.kind === kind && !term.isHidden);
  for (const tag of tags) {
    const key = normalizeName(tag);
    const term =
      known.find((item) => termNames(item).some((name) => sameStem(name, key))) ??
      known.find((item) =>
        otherTagNames(item.id).some((name) => sameStem(normalizeName(name), key)),
      );
    if (term && !ids.includes(term.id)) ids.push(term.id);
    else if (!term) unplaced.push(tag);
  }
  return { ids, unplaced };
}

// ---------- Places ----------

export function matchPlace(
  places: readonly CatalogPlace[],
  name: string,
  iso: string | null,
): string | null {
  const key = normalizeName(name);
  const country = iso
    ? places.find((place) => place.level === 'country' && place.isoCode === iso)
    : undefined;
  const named = places.filter((place) =>
    Object.values(place.names).some((value) => value && normalizeName(value) === key),
  );
  if (named.length && country) {
    // Prefer the place in the named country: walk up to the root.
    const byId = new Map(places.map((place) => [place.id, place]));
    const inCountry = named.find((place) => {
      let current: CatalogPlace | undefined = place;
      for (let depth = 0; current && depth < 6; depth++) {
        if (current.id === country.id) return true;
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
      return false;
    });
    if (inCountry) return inCountry.id;
  }
  return named[0]?.id ?? country?.id ?? null;
}

// ---------- The draft ----------

/** "Chefkoch, Alea1972: https://..." */
export function sourceAttribution(source: DraftRecipe['source']): string | null {
  const who = [source.name, source.author].filter(Boolean);
  const unique = who.filter((value, index) => who.indexOf(value) === index).join(', ');
  if (unique && source.url) return `${unique}: ${source.url}`;
  return unique || source.url || null;
}

/** The ingredient's name in the recipe; a unit the app has no code for stays in front. */
function ingredientText(
  row: DraftRecipe['ingredients'][number],
  language: DraftRecipe['language'],
) {
  if (row.unit || !row.unitText) return row.name;
  return language === 'it' ? `${row.unitText} di ${row.name}` : `${row.unitText} ${row.name}`;
}

/** The adjectives first, then what the source already had; no word twice. */
function joinPreparation(modifiers: readonly string[], existing: string | null): string | null {
  const parts = [...modifiers, ...(existing ? [existing] : [])];
  const seen = new Set<string>();
  const kept = parts.filter((part) => {
    const key = part.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return kept.length ? kept.join(', ') : null;
}

export function mapDraft(draft: DraftRecipe, catalog: Catalog): MappedDraft {
  const index = indexIngredients(catalog.ingredients);
  const questions: ImportQuestion[] = draft.uncertainties.map((uncertainty) => ({
    kind: 'reader',
    uncertainty,
  }));

  // Words that say what dish and where from: they decide between variants ("Pecorino").
  const dishText = normalizeName(
    [
      draft.title.value,
      draft.localDishName,
      draft.cuisine,
      draft.origin?.placeName,
      ...draft.tags,
    ].join(' '),
  );
  const ingredients = draft.ingredients.map((row, position) => ({
    index: position,
    ...matchIngredientName(
      index,
      row.name,
      dishText,
      draft.language === 'other' ? 'en' : draft.language,
    ),
  }));
  const catalogName = (id: string) => {
    const names = catalog.ingredients.find((item) => item.id === id)?.names;
    const language = draft.language === 'other' ? 'en' : draft.language;
    return names?.[language] ?? names?.en ?? id;
  };
  for (const match of ingredients) {
    if (match.kind === 'exact') continue;
    const row = draft.ingredients[match.index];
    if (row) {
      questions.push({
        kind: 'ingredient',
        index: match.index,
        name: row.name,
        candidates: match.candidates,
      });
    }
  }

  if (draft.servings.value === null || draft.servings.confidence !== 'high') {
    questions.push({ kind: 'servings' });
  }
  const suggested = {
    placeId: draft.origin
      ? matchPlace(catalog.places, draft.origin.placeName, draft.origin.countryCode)
      : null,
  };

  const cuisine = matchTerm(catalog.terms, 'cuisine', draft.cuisine);
  const course = matchTerm(catalog.terms, 'course', draft.course);
  // An answer of the online function may still name feasts and traditions apart from the tags.
  const tags = matchLabels(catalog.terms, 'tag', [...draft.tags, ...draft.themes]);
  const appliances = matchLabels(catalog.terms, 'appliance', draft.appliances);

  const recipe: RecipeInputDraft = {
    title: draft.title.value,
    // Websites write the description as advertising; it stays under "Show the original".
    description: draft.source.kind === 'url' ? null : draft.description,
    servingsBase: draft.servings.value ?? 4,
    yieldNote: draft.yieldNote,
    servingSize: draft.servingSize,
    cuisine,
    course,
    tags: tags.ids,
    difficulty: draft.difficulty,
    prepMin: draft.prepMin,
    cookMin: draft.cookMin,
    restMin: draft.restMin,
    notes: draft.notes,
    goodToKnow: draft.goodToKnow,
    sourceAttribution: sourceAttribution(draft.source),
    dishLocalName: draft.localDishName,
    ingredients: draft.ingredients.map((row, position) => {
      const match = ingredients[position];
      const placed = match?.ingredientId != null && match.usedText;
      return {
        ingredientId: match?.ingredientId ?? null,
        // A placed line keeps only the ingredient's own words; adjectives move to the preparation.
        rawText: placed
          ? ingredientText({ ...row, name: match.usedText ?? row.name }, draft.language)
          : ingredientText(row, draft.language),
        quantity: row.quantity,
        unit: row.unit,
        preparation: placed
          ? joinPreparation(match.modifiers ?? [], row.preparation)
          : row.preparation,
        groupLabel: row.groupLabel,
        optional: row.optional,
        alternatives: (match?.alternatives ?? []).map((id) => ({
          ingredientId: id,
          rawText: catalogName(id),
        })),
      };
    }),
    steps: draft.steps.map((step) => ({
      text: step.text,
      temperatureC: step.temperatureC,
      durationSec: step.durationMin === null ? null : step.durationMin * 60,
      timer: step.durationMin !== null,
    })),
    appliances: appliances.ids.map((termId) => ({ termId })),
    origins: suggested.placeId ? [{ placeId: suggested.placeId, role: 'primary' }] : [],
  };

  return {
    recipe,
    ingredients,
    questions,
    suggested,
    unplaced: {
      cuisine: cuisine ? null : draft.cuisine,
      course: course ? null : draft.course,
      tags: tags.unplaced,
    },
  };
}
