// Turns dictionary dishes and own recipes into title candidates and into the form
// values they suggest. Pure; numbers stay text like in the form.
import type { ArchiveDish, DishRow } from '@/db/repositories/dishes';
import { tagOfTheme } from '@/db/seed/oldTags';
import type { Language } from '@/i18n/languages';
import type { RecipeFormValues } from '@/features/recipes/form';

import type { Candidate } from './match';

/** Form fields that can be filled in for the user. */
export const SUGGESTIBLE_FIELDS = [
  'title',
  'description',
  'servings',
  'yieldNote',
  'servingSize',
  'prepMin',
  'cookMin',
  'restMin',
  'difficulty',
  'course',
  'cuisine',
  'tags',
  'origins',
  'dishLocalName',
  'ingredients',
  'appliances',
  'steps',
  'notes',
  'goodToKnow',
] as const satisfies readonly (keyof RecipeFormValues)[];

export type SuggestibleField = (typeof SUGGESTIBLE_FIELDS)[number];
export type SuggestibleValues = Pick<RecipeFormValues, SuggestibleField>;

const text = (value: number | null) => (value === null ? '' : String(value));

/** Name in the UI language, else English, else any name it has. */
export function dishLabel(dish: Pick<DishRow, 'names'>, language: Language): string {
  return dish.names[language] ?? dish.names.en ?? dish.names.local ?? '';
}

export function dishCandidates(dishes: readonly DishRow[], language: Language): Candidate[] {
  return dishes.map((dish) => ({
    id: dish.id,
    source: 'dictionary',
    label: dishLabel(dish, language),
    names: [...Object.values(dish.names).filter((name): name is string => !!name), ...dish.aliases],
  }));
}

export function archiveCandidates(recipes: readonly ArchiveDish[]): Candidate[] {
  return recipes.map((recipe) => ({
    id: recipe.id,
    source: 'archive',
    label: recipe.title,
    names: recipe.dishLocalName ? [recipe.title, recipe.dishLocalName] : [recipe.title],
  }));
}

/** Everything the dictionary knows about a dish, as form values. Empty ones are left out. */
export function dishSuggestion(dish: DishRow, language: Language): Partial<SuggestibleValues> {
  return {
    title: dishLabel(dish, language),
    dishLocalName: dish.names.local ?? '',
    cuisine: dish.cuisine ?? '',
    course: dish.course ?? '',
    difficulty: dish.difficulty,
    prepMin: text(dish.prepMin),
    cookMin: text(dish.cookMin),
    origins: dish.placeId ? [{ placeId: dish.placeId, role: 'primary' }] : [],
    tags: dish.themeIds.map(tagOfTheme),
  };
}

/** What one of the user's own recipes suggests for a new one with the same name. */
export function archiveSuggestion(recipe: ArchiveDish): Partial<SuggestibleValues> {
  return {
    title: recipe.title,
    dishLocalName: recipe.dishLocalName ?? '',
    cuisine: recipe.cuisine ?? '',
    course: recipe.course ?? '',
    difficulty: recipe.difficulty,
    prepMin: text(recipe.prepMin),
    cookMin: text(recipe.cookMin),
  };
}
