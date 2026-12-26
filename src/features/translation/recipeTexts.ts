// A recipe in another language (docs/adr/0016). A translation is a map from each text of the
// original to its translation. Amounts, units, times and temperatures are never in it: they are
// the original's own numbers, written in the wanted language by the app. Pure.
import type { RecipeDetail } from '@/db/repositories/recipes';
import type { I18nText } from '@/db/schema/types';
import { normalizeName } from '@/features/suggestions/match';
import { isLanguage, type Language } from '@/i18n/languages';
import { tidyText } from '@/lib/tidyText';
import type { GlossaryEntry } from '@/features/import/ai/translate';

export const TEXT_KINDS = [
  'title',
  'description',
  'yieldNote',
  'servingSize',
  'group',
  'ingredient',
  'preparation',
  'step',
  'notes',
  'goodToKnow',
  'variantSummary',
] as const;
export type TextKind = (typeof TEXT_KINDS)[number];
export type RecipeText = { text: string; kind: TextKind };
export type Translation = Readonly<Record<string, string>>;

/**
 * Finds the translation of a text. Spaces do not count: a recipe or a translation saved before
 * extra spaces were taken out still fits its other half.
 */
function finder(texts: Translation): (text: string) => string | undefined {
  const byTidy = new Map(Object.entries(texts).map(([text, value]) => [tidyText(text), value]));
  return (text) => {
    const found = byTidy.get(tidyText(text));
    return found?.trim() ? found : undefined;
  };
}

/** Runs `change` over every text of the recipe that can be translated. */
function mapTexts(
  detail: RecipeDetail,
  change: (text: string, kind: TextKind) => string,
): RecipeDetail {
  const { recipe } = detail;
  const optional = (text: string | null, kind: TextKind) =>
    text && text.trim() !== '' ? change(text, kind) : text;
  return {
    ...detail,
    recipe: {
      ...recipe,
      title: change(recipe.title, 'title'),
      variantSummary: optional(recipe.variantSummary, 'variantSummary'),
      description: optional(recipe.description, 'description'),
      yieldNote: optional(recipe.yieldNote, 'yieldNote'),
      servingSize: optional(recipe.servingSize, 'servingSize'),
      notes: optional(recipe.notes, 'notes'),
      goodToKnow: optional(recipe.goodToKnow, 'goodToKnow'),
    },
    ingredients: detail.ingredients.map((row) => ({
      ...row,
      groupLabel: optional(row.groupLabel, 'group'),
      rawText: change(row.rawText, 'ingredient'),
      preparation: optional(row.preparation, 'preparation'),
      alternatives: row.alternatives.map((other) => ({
        ...other,
        rawText: change(other.rawText, 'ingredient'),
      })),
    })),
    steps: detail.steps.map((step) => ({ ...step, text: change(step.text, 'step') })),
  };
}

/** What the ingredient lines say, alternatives included. */
export const ingredientLines = (detail: RecipeDetail): string[] =>
  detail.ingredients.flatMap((row) => [row.rawText, ...row.alternatives.map((alt) => alt.rawText)]);

/** Every text once, in reading order. */
export function recipeTexts(detail: RecipeDetail): RecipeText[] {
  const found = new Map<string, RecipeText>();
  mapTexts(detail, (text, kind) => {
    if (!found.has(text)) found.set(text, { text, kind });
    return text;
  });
  return [...found.values()].sort(
    (a, b) => TEXT_KINDS.indexOf(a.kind) - TEXT_KINDS.indexOf(b.kind),
  );
}

/** Texts the translation does not have yet, e.g. a step added after it was made. */
export function missingTexts(detail: RecipeDetail, texts: Translation): RecipeText[] {
  const find = finder(texts);
  return recipeTexts(detail).filter((item) => find(item.text) === undefined);
}

/** The recipe as it reads in the other language; a text without a translation stays as it is. */
export function translateDetail(detail: RecipeDetail, texts: Translation): RecipeDetail {
  const find = finder(texts);
  return mapTexts(detail, (text) => find(text) ?? text);
}

type Food = { id: string; names: I18nText };

/** Names in the language of the recipe, for lines nobody linked. A name of two foods is none. */
function byName(from: string | null, foods: ReadonlyMap<string, Food>): Map<string, Food | null> {
  const names = new Map<string, Food | null>();
  if (!isLanguage(from)) return names;
  for (const food of foods.values()) {
    const key = normalizeName(food.names[from] ?? '');
    if (key !== '') names.set(key, names.has(key) ? null : food);
  }
  return names;
}

/** "tomato" stays small in Italian; German nouns keep their capital. */
function likeWritten(target: string, text: string, to: Language): string {
  const small = to !== 'de' && /^\p{Ll}/u.test(text);
  return small ? target.charAt(0).toLowerCase() + target.slice(1) : target;
}

/**
 * Ingredient lines the ingredient list can translate by itself: a line written like one of the
 * names of its food. No AI needed, and the word is the same in every recipe.
 */
export function knownTexts(
  detail: RecipeDetail,
  foods: ReadonlyMap<string, Food>,
  to: Language,
): Translation {
  const known: Record<string, string> = {};
  const named = byName(detail.recipe.languageOriginal, foods);
  const add = (ingredientId: string | null, text: string) => {
    const key = normalizeName(text);
    const names = (ingredientId ? foods.get(ingredientId) : named.get(key))?.names;
    const target = names?.[to];
    if (!names || !target) return;
    if (!Object.values(names).some((name) => name && normalizeName(name) === key)) return;
    known[text] = likeWritten(target, text, to);
  };
  for (const row of detail.ingredients) {
    add(row.ingredientId, row.rawText);
    for (const other of row.alternatives) add(other.ingredientId, other.rawText);
  }
  return known;
}

/**
 * Names of the ingredient list inside longer lines ("zucchero a velo per spolverare"), for the
 * AI: it translates the line, but calls the food what the app calls it. The longest name wins.
 */
export function ingredientGlossary(
  lines: readonly string[],
  foods: ReadonlyMap<string, Food>,
  from: string | null,
  to: Language,
): GlossaryEntry[] {
  if (!isLanguage(from) || from === to) return [];
  const names = [...byName(from, foods)].sort(([a], [b]) => b.length - a.length);
  const found = new Map<string, GlossaryEntry>();
  for (const line of lines) {
    let rest = ` ${normalizeName(line)} `;
    for (const [key, food] of names) {
      const target = food?.names[to];
      if (!rest.includes(` ${key} `)) continue;
      rest = rest.replace(` ${key} `, ' | ');
      const source = food?.names[from];
      if (!source || !target || found.has(key)) continue;
      found.set(key, {
        from: likeWritten(source, line, from),
        to: likeWritten(target, line, to),
      });
    }
  }
  return [...found.values()];
}
