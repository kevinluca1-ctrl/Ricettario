// Ranks recipes for what the user typed. Every typed word has to be found somewhere in the
// recipe; where it is found decides the score: a title beats an ingredient, which beats a
// word in the method. Pure: the documents come from the database (db/repositories/search.ts).
import { bestMatch, fold, rememberingMatcher, wordsOf, type Matcher } from './text';

/** The searchable text of one recipe, by place. Names of terms are in every language. */
export type RecipeText = {
  id: string;
  /** Every name of the dish: as written, local, and in other languages. */
  titles: readonly string[];
  /** Ingredient lines as written, plus the library names of the linked ingredients. */
  ingredients: readonly string[];
  /** Cuisine, course, tags, themes and origin places, in all languages. */
  labels: readonly string[];
  notes: string;
  steps: string;
};

type Field = 'title' | 'ingredients' | 'labels' | 'notes' | 'steps';

const WEIGHT: Record<Field, number> = {
  title: 10,
  ingredients: 6,
  labels: 5,
  notes: 2,
  steps: 1.5,
};

/** A recipe prepared once, so typing does not fold its text again on every key. */
export type RecipeDoc = {
  id: string;
  titles: readonly string[];
  fields: Record<Field, readonly string[]>;
};

export function buildRecipeDoc(text: RecipeText): RecipeDoc {
  return {
    id: text.id,
    titles: text.titles.map(fold),
    fields: {
      title: wordsOf(text.titles.join(' ')),
      ingredients: wordsOf(text.ingredients.join(' ')),
      labels: wordsOf(text.labels.join(' ')),
      notes: wordsOf(text.notes),
      steps: wordsOf(text.steps),
    },
  };
}

const FIELDS = Object.keys(WEIGHT) as Field[];

/** The score of one recipe, 0 when a typed word is nowhere in it. */
export function scoreRecipe(
  doc: RecipeDoc,
  queryWords: readonly string[],
  match?: Matcher,
): number {
  if (queryWords.length === 0) return 0;
  let total = 0;
  for (const word of queryWords) {
    let best = 0;
    for (const field of FIELDS) {
      // Fields come heaviest first: a lighter one cannot beat what is already found.
      if (WEIGHT[field] <= best) break;
      const score = WEIGHT[field] * bestMatch(word, doc.fields[field], match);
      if (score > best) best = score;
    }
    if (best === 0) return 0;
    total += best;
  }
  const phrase = queryWords.join(' ');
  if (doc.titles.some((title) => title.startsWith(phrase))) total += 10;
  else if (doc.titles.some((title) => title.includes(phrase))) total += 5;
  return total;
}

/** Ids of the recipes that match, best first; equal scores keep the order they came in. */
export function rankRecipes(docs: readonly RecipeDoc[], query: string): string[] {
  const words = wordsOf(query);
  if (words.length === 0) return docs.map((doc) => doc.id);
  const match = rememberingMatcher();
  return docs
    .map((doc, order) => ({ id: doc.id, order, score: scoreRecipe(doc, words, match) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((entry) => entry.id);
}
