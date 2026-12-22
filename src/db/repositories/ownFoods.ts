// Ingredients of the user's own: added when a recipe or the pantry names a food the list does not
// have, and named in all languages later (docs/adr/0016). What is in them is unknown, so they
// never make a recipe count as fitting a diet.
import { and, asc, count, eq } from 'drizzle-orm';

import { ownFoodName, missingLanguages, sourceName } from '@/features/ingredients/ownFoods';
import { createFoodResolver, type FoodResolver } from '@/features/ingredients/resolveFood';
import { wordForms } from '@/features/import/mapDraft';
import { needsTitle } from '@/features/titles/titles';
import { normalizeName } from '@/features/suggestions/match';
import type { Language } from '@/i18n/languages';
import { newId } from '@/lib/id';

import {
  ingredients,
  recipeIngredients,
  recipes,
  recipeTranslations,
  terms,
} from '../schema/tables';
import type { I18nText } from '../schema/types';
import type { AppDb } from '../types';
import { listIngredients, type IngredientRow } from './ingredients';
import { listSpellings } from './spellings';
import { capitalizeFirst } from './terms';

/** The category of a food nobody has sorted yet; it has a plain icon and the last aisle. */
export const OWN_FOOD_CATEGORY = 'other';

/**
 * Finds the ingredient a text names, or adds one. It links whole names only (any language, plural
 * or a spelling the user taught). A text the resolver merely recognises in part ("smoked salmon
 * trout") stays text: it is neither that food for certain nor surely a new one. Null as well when
 * the text is more than a name. Reads the list once, for all lines of a recipe.
 */
export function foodPlacer(db: AppDb, language: Language): (text: string) => string | null {
  type Known = {
    byName: Map<string, string | null>;
    learned: ReturnType<typeof listSpellings>;
    ids: Set<string>;
    resolve: FoodResolver;
  };
  let known: Known | null = null;
  const forms = (key: string) => (key.includes(' ') ? [key] : [key, ...wordForms(key)]);
  const load = (): Known => {
    const foods = listIngredients(db);
    const learned = listSpellings(db);
    const byName = new Map<string, string | null>();
    for (const food of foods) {
      for (const name of [...Object.values(food.names), ...Object.values(food.synonyms).flat()]) {
        const key = name ? normalizeName(name) : '';
        if (key === '') continue;
        // Two foods with one name ("Speck"): not ours to decide.
        byName.set(key, byName.has(key) && byName.get(key) !== food.id ? null : food.id);
      }
    }
    return {
      byName,
      learned,
      ids: new Set(foods.map((food) => food.id)),
      resolve: createFoodResolver(foods, learned),
    };
  };
  return (text) => {
    const name = ownFoodName(text);
    const key = name ? normalizeName(name) : '';
    if (!name || key === '') return null;
    known ??= load();
    const taught = known.learned.get(key);
    if (taught && known.ids.has(taught)) return taught;
    for (const form of forms(key)) {
      const found = known.byName.get(form);
      if (found !== undefined) return found;
    }
    if (known.resolve(name) !== null) return null;
    const id = `own.${newId()}`;
    db.insert(ingredients)
      .values({ id, names: { [language]: name }, category: OWN_FOOD_CATEGORY, isSeeded: false })
      .run();
    known.byName.set(key, id);
    return id;
  };
}

export type OwnFood = IngredientRow & { recipes: number };

export function listOwnFoods(db: AppDb): OwnFood[] {
  const used = new Map(
    db
      .select({ id: recipeIngredients.ingredientId, n: count() })
      .from(recipeIngredients)
      .groupBy(recipeIngredients.ingredientId)
      .all()
      .map((row) => [row.id, row.n]),
  );
  return db
    .select()
    .from(ingredients)
    .where(eq(ingredients.isSeeded, false))
    .orderBy(asc(ingredients.id))
    .all()
    .map((row) => ({ ...row, recipes: used.get(row.id) ?? 0 }));
}

/** Names and category as the user wants them; a name they changed is no longer the AI's. */
export function updateOwnFood(
  db: AppDb,
  id: string,
  input: { names: Partial<Record<Language, string>>; category: string },
): void {
  const row = db.select().from(ingredients).where(eq(ingredients.id, id)).get();
  if (!row || row.isSeeded) return;
  const names: I18nText = { ...row.names };
  const aiNames = new Set(row.aiNames);
  for (const [language, text] of Object.entries(input.names) as [Language, string][]) {
    const clean = capitalizeFirst(text.trim());
    if (clean === (row.names[language] ?? '')) continue;
    if (clean === '') delete names[language];
    else names[language] = clean;
    aiNames.delete(language);
  }
  // An ingredient without any name could not be shown.
  if (sourceName(names) === '') return;
  db.update(ingredients)
    .set({ names, category: input.category, aiNames: [...aiNames] })
    .where(eq(ingredients.id, id))
    .run();
}

export type UnnamedItem = {
  kind: 'ingredient' | 'term' | 'recipe';
  id: string;
  source: string;
  missing: Language[];
};

/** Own ingredients and own tags, cuisines and courses without a name in every language. */
export function listUnnamed(db: AppDb): UnnamedItem[] {
  const pick = (kind: UnnamedItem['kind'], rows: { id: string; names: I18nText }[]) =>
    rows.flatMap((row) => {
      const missing = missingLanguages(row.names);
      const source = sourceName(row.names);
      return missing.length > 0 && source ? [{ kind, id: row.id, source, missing }] : [];
    });
  return [
    ...pick(
      'ingredient',
      db.select().from(ingredients).where(eq(ingredients.isSeeded, false)).all(),
    ),
    ...pick(
      'term',
      db
        .select()
        .from(terms)
        .where(and(eq(terms.isSeeded, false), eq(terms.isHidden, false)))
        .all(),
    ),
  ];
}

/** Recipe titles nobody has a name for in this language yet (ADR-0023). */
export function listUntitled(db: AppDb, language: Language): UnnamedItem[] {
  return db
    .select({ recipe: recipes, saved: recipeTranslations.title })
    .from(recipes)
    .leftJoin(
      recipeTranslations,
      and(eq(recipeTranslations.recipeId, recipes.id), eq(recipeTranslations.language, language)),
    )
    .all()
    .flatMap(({ recipe, saved }) =>
      needsTitle(recipe, saved, language)
        ? [{ kind: 'recipe' as const, id: recipe.id, source: recipe.title, missing: [language] }]
        : [],
    );
}

/** Puts an AI name into a language that is still empty; a name typed meanwhile wins. */
export function saveAiNames(
  db: AppDb,
  language: Language,
  items: readonly { kind: UnnamedItem['kind']; id: string; source: string; name: string }[],
): void {
  db.transaction((tx) => {
    for (const { kind, id, source, name } of items) {
      if (kind === 'recipe') {
        const title = name.trim().slice(0, 120);
        const recipe = tx.select().from(recipes).where(eq(recipes.id, id)).get();
        // Renamed while the AI was at it: the answer belongs to the old title.
        if (!recipe || !title || recipe.title !== source || recipe.titleNames[language]) continue;
        tx.update(recipes)
          .set({ titleNames: { ...recipe.titleNames, [language]: title } })
          .where(eq(recipes.id, id))
          .run();
        continue;
      }
      const table = kind === 'ingredient' ? ingredients : terms;
      const row = tx
        .select({ names: table.names, aiNames: table.aiNames })
        .from(table)
        .where(eq(table.id, id))
        .get();
      const clean = capitalizeFirst(name.trim()).slice(0, 80);
      if (!row || clean === '' || row.names[language]?.trim()) continue;
      tx.update(table)
        .set({
          names: { ...row.names, [language]: clean },
          aiNames: [...new Set([...row.aiNames, language])],
        })
        .where(eq(table.id, id))
        .run();
    }
  });
}
