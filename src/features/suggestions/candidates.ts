// Turns dictionary dishes and own recipes into title candidates and into the form
// values they suggest. Pure; numbers stay text like in the form.
import type { ArchiveDish, DishRow } from '@/db/repositories/dishes';
import type { Language } from '@/i18n/languages';
import type { RecipeFormValues } from '@/features/recipes/form';

import type { Candidate } from './match';

/**
 * Form fields that can hold a suggestion, by the area they are shown and decided in
 * (ADR-0015): the user keeps or removes an area, or edits a single field.
 */
export const SUGGESTION_AREAS = {
  basics: [
    'title',
    'description',
    'servings',
    'yieldNote',
    'prepMin',
    'cookMin',
    'restMin',
    'difficulty',
  ],
  kind: ['course', 'cuisine', 'tags', 'origins', 'themeIds', 'dishLocalName'],
  ingredients: ['ingredients'],
  steps: ['appliances', 'steps'],
  notes: ['notes', 'goodToKnow'],
} as const;

export type SuggestionArea = keyof typeof SUGGESTION_AREAS;
export type SuggestibleField = (typeof SUGGESTION_AREAS)[SuggestionArea][number];
export const SUGGESTION_AREA_NAMES = Object.keys(SUGGESTION_AREAS) as SuggestionArea[];
export const SUGGESTIBLE_FIELDS: readonly SuggestibleField[] = SUGGESTION_AREA_NAMES.flatMap(
  (area): readonly SuggestibleField[] => SUGGESTION_AREAS[area],
);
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
    themeIds: dish.themeIds,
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
