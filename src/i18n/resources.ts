import deCommon from './locales/de/common.json';
import deRecipes from './locales/de/recipes.json';
import enCommon from './locales/en/common.json';
import enRecipes from './locales/en/recipes.json';
import itCommon from './locales/it/common.json';
import itRecipes from './locales/it/recipes.json';
import type { Language } from './languages';

export const NAMESPACES = ['common', 'recipes'] as const;
export type Namespace = (typeof NAMESPACES)[number];
export const DEFAULT_NAMESPACE = 'common';

export const resources = {
  de: { common: deCommon, recipes: deRecipes },
  en: { common: enCommon, recipes: enRecipes },
  it: { common: itCommon, recipes: itRecipes },
} as const satisfies Record<Language, Record<Namespace, unknown>>;
