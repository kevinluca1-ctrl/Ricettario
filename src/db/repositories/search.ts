// The text of every recipe for search (features/search): title, ingredient lines, labels in
// all languages, notes and steps. Read in a few queries and put together here; the matching
// itself is pure and lives in features/search.
import { allTitles } from '@/features/titles/titles';
import type { RecipeText } from '@/features/search/recipeSearch';

import {
  ingredients,
  places,
  recipeIngredients,
  recipeOrigins,
  recipes,
  recipeTranslations,
  recipeSteps,
  recipeThemes,
  terms,
  themes,
} from '../schema/tables';
import type { AppDb } from '../types';

type Names = Partial<Record<string, string | undefined>>;

const allNames = (names: Names): string[] =>
  Object.values(names).filter((name): name is string => !!name);

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** One entry per recipe, in no particular order. */
export function listRecipeTexts(db: AppDb): RecipeText[] {
  const termNames = new Map(
    db
      .select()
      .from(terms)
      .all()
      .map((t) => [t.id, allNames(t.names)]),
  );
  const themeNames = new Map(
    db
      .select()
      .from(themes)
      .all()
      .map((t) => [t.id, allNames(t.names)]),
  );
  const placeRows = db.select().from(places).all();
  const placeById = new Map(placeRows.map((place) => [place.id, place]));
  // A place is found by its own name and by the names of the places above it.
  const placeNames = (id: string): string[] => {
    const names: string[] = [];
    const seen = new Set<string>();
    let current = placeById.get(id);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      names.push(...allNames(current.names));
      current = current.parentId ? placeById.get(current.parentId) : undefined;
    }
    return names;
  };
  const ingredientNames = new Map(
    db
      .select({ id: ingredients.id, names: ingredients.names, synonyms: ingredients.synonyms })
      .from(ingredients)
      .all()
      .map((row) => [
        row.id,
        [...allNames(row.names), ...Object.values(row.synonyms).flatMap((list) => list ?? [])],
      ]),
  );

  const lines = new Map<string, string[]>();
  const lineRows = db
    .select({
      recipeId: recipeIngredients.recipeId,
      rawText: recipeIngredients.rawText,
      ingredientId: recipeIngredients.ingredientId,
    })
    .from(recipeIngredients)
    .all();
  for (const row of lineRows) {
    push(lines, row.recipeId, row.rawText);
    if (row.ingredientId) {
      for (const name of ingredientNames.get(row.ingredientId) ?? [])
        push(lines, row.recipeId, name);
    }
  }
  const steps = new Map<string, string[]>();
  const stepRows = db
    .select({ recipeId: recipeSteps.recipeId, text: recipeSteps.text })
    .from(recipeSteps)
    .all();
  for (const row of stepRows) push(steps, row.recipeId, row.text);
  const origins = new Map<string, string[]>();
  const namesOfPlace = new Map<string, string[]>();
  for (const { recipeId, placeId } of db.select().from(recipeOrigins).all()) {
    const names = namesOfPlace.get(placeId) ?? placeNames(placeId);
    namesOfPlace.set(placeId, names);
    for (const name of names) push(origins, recipeId, name);
  }
  const themeLabels = new Map<string, string[]>();
  for (const row of db.select().from(recipeThemes).all()) {
    for (const name of themeNames.get(row.themeId) ?? []) push(themeLabels, row.recipeId, name);
  }

  // Found by the words of every language the recipe has.
  const translated = new Map<string, string[]>();
  const savedTitles = new Map<string, string[]>();
  const translationRows = db
    .select({
      recipeId: recipeTranslations.recipeId,
      title: recipeTranslations.title,
      texts: recipeTranslations.texts,
    })
    .from(recipeTranslations)
    .all();
  for (const row of translationRows) {
    if (row.title) push(savedTitles, row.recipeId, row.title);
    for (const text of Object.values(row.texts)) push(translated, row.recipeId, text);
  }

  return db
    .select({
      id: recipes.id,
      title: recipes.title,
      dishLocalName: recipes.dishLocalName,
      languageOriginal: recipes.languageOriginal,
      titleNames: recipes.titleNames,
      description: recipes.description,
      notes: recipes.notes,
      goodToKnow: recipes.goodToKnow,
      cuisine: recipes.cuisine,
      course: recipes.course,
      tags: recipes.tags,
      sourceAttribution: recipes.sourceAttribution,
    })
    .from(recipes)
    .all()
    .map((row) => ({
      id: row.id,
      titles: allTitles(row, savedTitles.get(row.id) ?? []),
      ingredients: lines.get(row.id) ?? [],
      labels: [
        ...(row.cuisine ? (termNames.get(row.cuisine) ?? [row.cuisine]) : []),
        ...(row.course ? (termNames.get(row.course) ?? [row.course]) : []),
        ...row.tags.flatMap((tag) => termNames.get(tag) ?? [tag]),
        ...(themeLabels.get(row.id) ?? []),
        ...(origins.get(row.id) ?? []),
        ...(row.sourceAttribution ? [row.sourceAttribution] : []),
      ],
      notes: [row.description, row.notes, row.goodToKnow, ...(translated.get(row.id) ?? [])]
        .filter(Boolean)
        .join(' '),
      steps: (steps.get(row.id) ?? []).join(' '),
    }));
}
