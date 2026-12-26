import deAtlas from './locales/de/atlas.json';
import deCommon from './locales/de/common.json';
import deDiscover from './locales/de/discover.json';
import deExport from './locales/de/export.json';
import deGuide from './locales/de/guide.json';
import deHelp from './locales/de/help.json';
import deNews from './locales/de/news.json';
import dePantry from './locales/de/pantry.json';
import deRecipes from './locales/de/recipes.json';
import deWelcome from './locales/de/welcome.json';
import enAtlas from './locales/en/atlas.json';
import enCommon from './locales/en/common.json';
import enDiscover from './locales/en/discover.json';
import enExport from './locales/en/export.json';
import enGuide from './locales/en/guide.json';
import enHelp from './locales/en/help.json';
import enNews from './locales/en/news.json';
import enPantry from './locales/en/pantry.json';
import enRecipes from './locales/en/recipes.json';
import enWelcome from './locales/en/welcome.json';
import itAtlas from './locales/it/atlas.json';
import itCommon from './locales/it/common.json';
import itDiscover from './locales/it/discover.json';
import itExport from './locales/it/export.json';
import itGuide from './locales/it/guide.json';
import itHelp from './locales/it/help.json';
import itNews from './locales/it/news.json';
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
  'guide',
  'help',
  'news',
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
    guide: deGuide,
    help: deHelp,
    news: deNews,
  },
  en: {
    common: enCommon,
    recipes: enRecipes,
    atlas: enAtlas,
    pantry: enPantry,
    export: enExport,
    discover: enDiscover,
    welcome: enWelcome,
    guide: enGuide,
    help: enHelp,
    news: enNews,
  },
  it: {
    common: itCommon,
    recipes: itRecipes,
    atlas: itAtlas,
    pantry: itPantry,
    export: itExport,
    discover: itDiscover,
    welcome: itWelcome,
    guide: itGuide,
    help: itHelp,
    news: itNews,
  },
} as const satisfies Record<Language, Record<Namespace, unknown>>;
