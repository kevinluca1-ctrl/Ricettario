import type { TFunction } from 'i18next';

/** The diets someone follows and the allergens they avoid, in their language, for the AI. */
export type DietWords = { diets: string[]; without: string[] };

export const NO_DIET: DietWords = { diets: [], without: [] };

export const hasDiet = ({ diets, without }: DietWords) => diets.length + without.length > 0;

/** "Vegetarian, without Milk, Nuts" */
export const dietText = ({ diets, without }: DietWords, t: TFunction<'recipes'>) =>
  [
    ...diets,
    ...(without.length > 0 ? [t('start.draft.without', { list: without.join(', ') })] : []),
  ].join(', ');
