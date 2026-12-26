import 'i18next';
import type enAtlas from './locales/en/atlas.json';
import type enCommon from './locales/en/common.json';
import type enDiscover from './locales/en/discover.json';
import type enExport from './locales/en/export.json';
import type enGuide from './locales/en/guide.json';
import type enHelp from './locales/en/help.json';
import type enNews from './locales/en/news.json';
import type enPantry from './locales/en/pantry.json';
import type enRecipes from './locales/en/recipes.json';
import type enWelcome from './locales/en/welcome.json';

// English is the reference locale: t() keys are type-checked against it.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: typeof enCommon;
      recipes: typeof enRecipes;
      atlas: typeof enAtlas;
      pantry: typeof enPantry;
      export: typeof enExport;
      discover: typeof enDiscover;
      welcome: typeof enWelcome;
      guide: typeof enGuide;
      help: typeof enHelp;
      news: typeof enNews;
    };
  }
}
