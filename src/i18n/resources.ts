import deAtlas from './locales/de/atlas.json';
import deCommon from './locales/de/common.json';
import dePantry from './locales/de/pantry.json';
import deRecipes from './locales/de/recipes.json';
import enAtlas from './locales/en/atlas.json';
import enCommon from './locales/en/common.json';
import enPantry from './locales/en/pantry.json';
import enRecipes from './locales/en/recipes.json';
import itAtlas from './locales/it/atlas.json';
import itCommon from './locales/it/common.json';
import itPantry from './locales/it/pantry.json';
import itRecipes from './locales/it/recipes.json';
import type { Language } from './languages';

export const NAMESPACES = ['common', 'recipes', 'atlas', 'pantry'] as const;
export type Namespace = (typeof NAMESPACES)[number];
export const DEFAULT_NAMESPACE = 'common';

export const resources = {
  de: { common: deCommon, recipes: deRecipes, atlas: deAtlas, pantry: dePantry },
  en: { common: enCommon, recipes: enRecipes, atlas: enAtlas, pantry: enPantry },
  it: { common: itCommon, recipes: itRecipes, atlas: itAtlas, pantry: itPantry },
} as const satisfies Record<Language, Record<Namespace, unknown>>;
