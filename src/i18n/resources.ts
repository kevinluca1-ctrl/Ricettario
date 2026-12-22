import deAtlas from './locales/de/atlas.json';
import deCommon from './locales/de/common.json';
import deDiscover from './locales/de/discover.json';
import deExport from './locales/de/export.json';
import dePantry from './locales/de/pantry.json';
import deRecipes from './locales/de/recipes.json';
import deWelcome from './locales/de/welcome.json';
import enAtlas from './locales/en/atlas.json';
import enCommon from './locales/en/common.json';
import enDiscover from './locales/en/discover.json';
import enExport from './locales/en/export.json';
import enPantry from './locales/en/pantry.json';
import enRecipes from './locales/en/recipes.json';
import enWelcome from './locales/en/welcome.json';
import itAtlas from './locales/it/atlas.json';
import itCommon from './locales/it/common.json';
import itDiscover from './locales/it/discover.json';
import itExport from './locales/it/export.json';
import itPantry from './locales/it/pantry.json';
import itRecipes from './locales/it/recipes.json';
import itWelcome from './locales/it/welcome.json';
import type { Language } from './languages';

export const NAMESPACES = [
  'common',
  'recipes',
  'atlas',
  'pantry',
  'export',
  'discover',
  'welcome',
] as const;
export type Namespace = (typeof NAMESPACES)[number];
export const DEFAULT_NAMESPACE = 'common';

export const resources = {
  de: {
    common: deCommon,
    recipes: deRecipes,
    atlas: deAtlas,
    pantry: dePantry,
    export: deExport,
    discover: deDiscover,
    welcome: deWelcome,
  },
  en: {
    common: enCommon,
    recipes: enRecipes,
    atlas: enAtlas,
    pantry: enPantry,
    export: enExport,
    discover: enDiscover,
    welcome: enWelcome,
  },
  it: {
    common: itCommon,
    recipes: itRecipes,
    atlas: itAtlas,
    pantry: itPantry,
    export: itExport,
    discover: itDiscover,
    welcome: itWelcome,
  },
} as const satisfies Record<Language, Record<Namespace, unknown>>;
