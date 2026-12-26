// The one resolver of docs/adr/0008: a name as written, typed or printed -> the food of the
// library it means. First what the user taught the app, then the names of the library in every
// form (plural, umlaut, German compounds). A name it cannot place stays unplaced: lending one
// food's price or allergens to another is worse than a missing link. Pure; no AI, no database.
import type { IngredientRow } from '@/db/repositories/ingredients';
import {
  indexIngredients,
  matchIngredientName,
  wordForms,
  type IngredientIndex,
} from '@/features/import/mapDraft';
import { normalizeName } from '@/features/suggestions/match';

/** Folded name -> food, as the user linked it. */
export type LearnedSpellings = ReadonlyMap<string, string>;

export type FoodResolver = (name: string) => string | null;

/**
 * Words that make another food out of the word next to them: peanut butter is no butter, a
 * tomato soup no tomato, a cola with "zero sugar" no sugar.
 */
const CHANGES_FOOD = new Set(
  [
    'peanut erdnuss arachidi almond mandel mandorla mandorle coconut kokos kokosnuss cocco',
    'pistachio pistazie pistazien pistacchio macadamia walnut walnuss sesame sesam sesamo',
    'oat hafer avena soy soja soia rice reis riso cashew hazelnut haselnuss nocciola cocoa kakao',
    'cola zero light vegan vegane veganer veganes vegetarian vegetarische vegano plant based',
    'juice saft succo soup suppe zuppa sauce sosse salsa chips crisps patatine popcorn',
    'cookie cookies keks kekse biscotti biscuit biscuits cake kuchen torta ice eis gelato',
    'drink getrank bevanda tea tee smoothie limonade lemonade syrup sirup sciroppo',
    'powder pulver polvere instant fix gewurz seasoning aroma flavour flavor geschmack gusto',
    'salad salat insalata pizza burger sandwich baguette ravioli tortellini lasagne',
    'shampoo soap seife sapone creme lotion bar riegel barretta muesli musli bonbon candy',
    'free frei senza ohne without dessert pudding gum kaugummi',
  ]
    .join(' ')
    .split(' '),
);

/** The same at the start of a German compound ("Erdnussbutter", "Hafermilch"). */
const CHANGING_HEADS =
  'erdnuss mandel kokos hafer soja reis cashew haselnuss pistazie macadamia walnuss sesam kakao eis kase milch'.split(
    ' ',
  );

/** "Rispentomaten" is a tomato (the end names the food); "Kokosmilch" is no milk. */
function compound(index: IngredientIndex, word: string): string | null {
  for (let cut = 3; cut <= word.length - 4; cut++) {
    const head = word.slice(0, cut);
    for (const form of wordForms(word.slice(cut))) {
      const ids = index.names.get(form);
      if (ids?.length !== 1 || !ids[0]) continue;
      return CHANGING_HEADS.some((changer) => head.startsWith(changer)) ? null : ids[0];
    }
  }
  return null;
}

export function createFoodResolver(
  all: readonly IngredientRow[],
  learned: LearnedSpellings = new Map(),
): FoodResolver {
  const index = indexIngredients(all);
  const known = new Set(all.map((ingredient) => ingredient.id));
  return (name) => {
    const key = normalizeName(name);
    if (key === '') return null;
    const taught = learned.get(key);
    if (taught && known.has(taught)) return taught;
    // The whole name as the library writes it ("Curd cheese").
    const whole = index.names.get(key);
    if (whole?.length === 1 && whole[0]) return whole[0];
    const match = matchIngredientName(index, name);
    if (match.kind === 'exact' && match.ingredientId) {
      const left = (match.modifiers ?? []).flatMap((text) => normalizeName(text).split(' '));
      const changed = left.some((word) => wordForms(word).some((form) => CHANGES_FOOD.has(form)));
      return changed ? null : match.ingredientId;
    }
    const words = key.split(' ');
    if (words.some((word) => wordForms(word).some((form) => CHANGES_FOOD.has(form)))) return null;
    // In German the last word names the food, in Italian the first; one of them has to say it.
    for (const word of [words.at(-1), words[0]]) {
      const id = word ? compound(index, word) : null;
      if (id) return id;
    }
    return null;
  };
}
