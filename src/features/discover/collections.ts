// Collections of Discover (Phase 9, rebuilt in Phase 14): rules over the dish library and the
// user's own recipes, no AI and no fixed lists. Every cuisine gets the same kind of tile; no
// country is preferred. Which tiles are shown is decided in `tiles.ts`.
import type { I18nText } from '@/db/schema/types';

export const COLLECTION_GROUPS = ['mine', 'season', 'cuisine', 'food', 'time'] as const;
export type CollectionGroup = (typeof COLLECTION_GROUPS)[number];

export type CollectionRule = {
  id: string;
  group: CollectionGroup;
  icon: string;
  names: I18nText;
  /** Any of these cuisines. */
  cuisines?: readonly string[];
  courses?: readonly string[];
  /** Needs at least one of these foods. */
  ingredientIds?: readonly string[];
  maxMinutes?: number;
  /** At least this long: for days with time. */
  minMinutes?: number;
  /** Fits every one of these diets for certain. */
  dietIds?: readonly string[];
  /** A dish or recipe with this theme always belongs. */
  themeId?: string;
  /** Picked by hand: exactly these recipes, whatever else the rule says. */
  recipeIds?: readonly string[];
  /** Months it is made for; empty for all year. */
  months?: readonly number[];
};

const PASTRY = ['course.cookies', 'course.cake_pastry', 'course.dessert'];

export const COLLECTIONS: readonly CollectionRule[] = [
  {
    id: 'spring_greens',
    group: 'season',
    icon: 'sprout',
    names: { de: 'Frühlingsgrün', en: 'Spring greens', it: 'Verde di primavera' },
    ingredientIds: [
      'asparagus_green',
      'asparagus_white',
      'peas',
      'wild_garlic',
      'radish',
      'spinach',
      'fava_beans_fresh',
      'artichoke',
    ],
    months: [3, 4, 5],
  },
  {
    id: 'tomato_summer',
    group: 'season',
    icon: 'white-balance-sunny',
    names: { de: 'Tomatensommer', en: 'Tomato summer', it: 'Estate di pomodori' },
    ingredientIds: ['tomato', 'cherry_tomato', 'eggplant', 'zucchini', 'bell_pepper'],
    months: [6, 7, 8, 9],
  },
  {
    id: 'cool_plates',
    group: 'season',
    icon: 'thermometer-low',
    names: { de: 'Für heiße Tage', en: 'For hot days', it: 'Per le giornate calde' },
    courses: ['course.salad', 'course.starter'],
    months: [6, 7, 8],
  },
  {
    id: 'autumn_harvest',
    group: 'season',
    icon: 'leaf-maple',
    names: { de: 'Pilze, Kürbis, Kastanien', en: 'Autumn harvest', it: "Raccolto d'autunno" },
    ingredientIds: [
      'pumpkin',
      'mushroom',
      'porcini',
      'chanterelle',
      'chestnuts',
      'apple',
      'pear',
      'plum',
      'quince',
      'walnuts',
    ],
    months: [9, 10, 11],
  },
  {
    id: 'soup_weather',
    group: 'season',
    icon: 'pot-steam-outline',
    names: { de: 'Suppenwetter', en: 'Soup weather', it: 'Tempo da zuppa' },
    courses: ['course.soup'],
    months: [10, 11, 12, 1, 2, 3],
  },
  {
    id: 'cabbage_winter',
    group: 'season',
    icon: 'snowflake',
    names: { de: 'Winter mit Kohl und Wurzeln', en: 'Cabbage and roots', it: 'Cavoli e radici' },
    ingredientIds: [
      'white_cabbage',
      'red_cabbage',
      'savoy_cabbage',
      'kale',
      'black_kale',
      'sauerkraut',
      'celeriac',
      'parsnip',
      'beetroot',
      'turnip',
    ],
    months: [11, 12, 1, 2],
  },
  {
    id: 'christmas',
    group: 'season',
    icon: 'pine-tree',
    names: { de: 'Advent und Weihnachten', en: 'Advent and Christmas', it: 'Avvento e Natale' },
    themeId: 'christmas',
    months: [11, 12],
  },
  {
    id: 'new_year',
    group: 'season',
    icon: 'party-popper',
    names: { de: 'Silvester und Neujahr', en: 'New Year', it: 'Capodanno' },
    themeId: 'new_year',
    months: [12, 1],
  },
  {
    id: 'carnival',
    group: 'season',
    icon: 'drama-masks',
    names: { de: 'Karneval', en: 'Carnival', it: 'Carnevale' },
    themeId: 'carnival',
    months: [1, 2, 3],
  },
  {
    id: 'easter',
    group: 'season',
    icon: 'egg-easter',
    names: { de: 'Ostern', en: 'Easter', it: 'Pasqua' },
    themeId: 'easter',
    months: [3, 4],
  },
  {
    id: 'pulses',
    group: 'food',
    icon: 'seed-outline',
    names: {
      de: 'Linsen, Bohnen, Kichererbsen',
      en: 'Beans and lentils',
      it: 'Legumi',
    },
    ingredientIds: [
      'chickpeas',
      'lentils',
      'borlotti_beans',
      'cannellini_beans',
      'kidney_beans',
      'fava_beans_dried',
      'split_peas',
    ],
  },
  {
    id: 'fish',
    group: 'food',
    icon: 'fish',
    names: { de: 'Fisch und Meeresfrüchte', en: 'Fish and seafood', it: 'Pesce e frutti di mare' },
    ingredientIds: [
      'salmon',
      'smoked_salmon',
      'tuna_canned',
      'tuna_fresh',
      'cod',
      'salt_cod',
      'sea_bass',
      'sea_bream',
      'trout',
      'sardine',
      'anchovy',
      'herring',
      'mullet_roe',
      'swordfish',
      'shrimp',
      'mussels',
      'clams',
      'squid',
      'octopus',
      'cuttlefish',
      'lobster',
    ],
  },
  {
    id: 'potatoes',
    group: 'food',
    icon: 'circle-double',
    names: { de: 'Kartoffelküche', en: 'All about potatoes', it: 'Tutto patate' },
    ingredientIds: ['potato', 'sweet_potato'],
  },
  {
    id: 'rice_bowls',
    group: 'food',
    icon: 'rice',
    names: { de: 'Reis aus aller Welt', en: 'Rice around the world', it: 'Riso dal mondo' },
    ingredientIds: ['rice_arborio', 'rice_long', 'rice_basmati'],
  },
  {
    id: 'noodles',
    group: 'food',
    icon: 'noodles',
    names: { de: 'Pasta und Nudeln', en: 'Pasta and noodles', it: 'Pasta e noodles' },
    ingredientIds: [
      'pasta',
      'spaghetti',
      'linguine',
      'bucatini',
      'penne',
      'rigatoni',
      'fusilli',
      'orecchiette',
      'malloreddus',
      'tagliatelle',
      'pappardelle',
      'lasagne_sheets',
      'egg_noodles',
      'spaetzle',
      'short_pasta',
    ],
  },
  {
    id: 'eggs',
    group: 'food',
    icon: 'egg-outline',
    names: { de: 'Herzhaft mit Ei', en: 'Savory eggs', it: 'Uova salate' },
    ingredientIds: ['egg'],
    courses: [
      'course.breakfast',
      'course.main_course',
      'course.first_course',
      'course.snack',
      'course.starter',
      'course.one_dish_meal',
      'course.pizza_savory_bakes',
    ],
  },
  {
    id: 'cheese_melts',
    group: 'food',
    icon: 'cheese',
    names: { de: 'Mit viel Käse', en: 'Plenty of cheese', it: 'Con tanto formaggio' },
    ingredientIds: [
      'mozzarella',
      'gruyere',
      'emmental',
      'bergkaese',
      'raclette_cheese',
      'feta',
      'halloumi',
      'cheddar',
      'paneer',
      'kashkaval',
      'white_brine_cheese',
      'parmigiano',
    ],
  },
  {
    id: 'quick',
    group: 'time',
    icon: 'timer-outline',
    names: { de: 'In 30 Minuten fertig', en: 'Ready in 30 minutes', it: 'Pronto in 30 minuti' },
    courses: [
      'course.first_course',
      'course.main_course',
      'course.one_dish_meal',
      'course.soup',
      'course.salad',
      'course.snack',
      'course.breakfast',
    ],
    maxMinutes: 30,
  },
  {
    id: 'weekend',
    group: 'time',
    icon: 'clock-time-four-outline',
    names: { de: 'Für Tage mit viel Zeit', en: 'For slow weekends', it: 'Per chi ha tempo' },
    courses: ['course.main_course', 'course.one_dish_meal', 'course.soup'],
    minMinutes: 150,
  },
  {
    id: 'something_sweet',
    group: 'time',
    icon: 'cupcake',
    names: { de: 'Süßes unter einer Stunde', en: 'Sweet within an hour', it: "Dolci in un'ora" },
    courses: PASTRY,
    maxMinutes: 60,
  },
];

export type Matchable = {
  placeIds: readonly string[];
  cuisine: string | null;
  course: string | null;
  ingredientIds: readonly string[];
  themeIds: readonly string[];
  minutes: number | null;
  /** Diets it fits for certain. */
  dietIds: readonly string[];
};

export function inCollection(rule: CollectionRule, item: Matchable, recipeId?: string): boolean {
  if (rule.recipeIds) return recipeId !== undefined && rule.recipeIds.includes(recipeId);
  if (rule.themeId && item.themeIds.includes(rule.themeId)) return true;
  const { cuisines, courses, ingredientIds, maxMinutes, minMinutes, dietIds } = rule;
  // A rule that is only a theme has nothing else to match on.
  if (!cuisines && !courses && !ingredientIds && !maxMinutes && !minMinutes && !dietIds) {
    return false;
  }
  const minutes = item.minutes ?? 0;
  return (
    (!cuisines || (item.cuisine !== null && cuisines.includes(item.cuisine))) &&
    (!courses || (item.course !== null && courses.includes(item.course))) &&
    (!ingredientIds || ingredientIds.some((id) => item.ingredientIds.includes(id))) &&
    (!maxMinutes || (minutes > 0 && minutes <= maxMinutes)) &&
    (!minMinutes || minutes >= minMinutes) &&
    (!dietIds || dietIds.every((id) => item.dietIds.includes(id)))
  );
}

/** Cuisines with fewer dishes than this have no tile of their own, unless they are a favourite. */
export const CUISINE_MIN = 8;

/** Countries whose regions are part of the atlas: a cuisine's page leads on to them. */
export const CUISINE_COUNTRY: Readonly<Record<string, string>> = {
  'cuisine.italian': 'it',
  'cuisine.german': 'de',
  'cuisine.austrian': 'at',
};

export const cuisineCollection = (cuisine: { id: string; names: I18nText }): CollectionRule => ({
  id: cuisine.id,
  group: 'cuisine',
  icon: 'silverware-fork-knife',
  names: cuisine.names,
  cuisines: [cuisine.id],
});
