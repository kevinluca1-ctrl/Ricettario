// Themed collections (Phase 9): rules over the dish library and the user's own recipes, no AI
// and no fixed lists. A dish belongs to a collection when it fits every part of the rule.
import type { I18nText } from '@/db/schema/types';

export type CollectionRule = {
  id: string;
  icon: string;
  names: I18nText;
  /** This place or any place below it (ids are dotted paths). */
  placeId?: string;
  courses?: readonly string[];
  /** Needs at least one of these foods. */
  ingredientIds?: readonly string[];
  maxMinutes?: number;
  /** Own recipes carry themes; a recipe with this theme always belongs. */
  themeId?: string;
  /** Months it is shown first; empty for all year. */
  months?: readonly number[];
};

export const COLLECTIONS: readonly CollectionRule[] = [
  {
    id: 'sardinian_table',
    icon: 'sheep',
    names: { de: 'Sardische Tafel', en: 'The Sardinian table', it: 'La tavola sarda' },
    placeId: 'it.sardegna',
  },
  {
    id: 'sardinian_sweets',
    icon: 'cookie-outline',
    names: { de: 'Sardische Festtage', en: 'Sardinian feast days', it: 'Feste in Sardegna' },
    placeId: 'it.sardegna',
    courses: ['course.dessert', 'course.cookies', 'course.cake_pastry', 'course.bread'],
    months: [11, 12, 1, 3, 4],
  },
  {
    id: 'roman_cuisine',
    icon: 'pillar',
    names: { de: 'Römische Küche', en: 'Roman cuisine', it: 'Cucina romana' },
    placeId: 'it.lazio',
  },
  {
    id: 'campania',
    icon: 'pizza',
    names: { de: 'Neapel und Kampanien', en: 'Naples and Campania', it: 'Napoli e la Campania' },
    placeId: 'it.campania',
  },
  {
    id: 'sicily',
    icon: 'fruit-citrus',
    names: { de: 'Sizilien', en: 'Sicily', it: 'Sicilia' },
    placeId: 'it.sicilia',
  },
  {
    id: 'bavaria',
    icon: 'glass-mug-variant',
    names: { de: 'Bayerische Wirtshausküche', en: 'Bavarian inn food', it: 'Osteria bavarese' },
    placeId: 'de.bayern',
    months: [9, 10],
  },
  {
    id: 'german_classics',
    icon: 'silverware-fork-knife',
    names: { de: 'Deutsche Klassiker', en: 'German classics', it: 'Classici tedeschi' },
    placeId: 'de',
  },
  {
    id: 'soup_weather',
    icon: 'pot-steam-outline',
    names: { de: 'Suppenwetter', en: 'Soup weather', it: 'Tempo da zuppa' },
    courses: ['course.soup', 'course.one_dish_meal'],
    months: [10, 11, 12, 1, 2, 3],
  },
  {
    id: 'cabbage_winter',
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
    ],
    months: [11, 12, 1, 2],
  },
  {
    id: 'tomato_summer',
    icon: 'white-balance-sunny',
    names: { de: 'Tomatensommer', en: 'Tomato summer', it: 'Estate di pomodori' },
    ingredientIds: ['tomato', 'cherry_tomato', 'eggplant', 'zucchini', 'bell_pepper'],
    months: [6, 7, 8, 9],
  },
  {
    id: 'cookie_season',
    icon: 'cookie',
    names: { de: 'Backen im Advent', en: 'Advent baking', it: "Dolci dell'Avvento" },
    courses: ['course.cookies', 'course.cake_pastry'],
    themeId: 'advent',
    months: [11, 12],
  },
  {
    id: 'christmas',
    icon: 'pine-tree',
    names: { de: 'Weihnachten', en: 'Christmas', it: 'Natale' },
    themeId: 'christmas',
    months: [11, 12],
  },
  {
    id: 'easter',
    icon: 'egg-easter',
    names: { de: 'Ostern', en: 'Easter', it: 'Pasqua' },
    themeId: 'easter',
    months: [3, 4],
  },
  {
    id: 'quick_first',
    icon: 'timer-outline',
    names: { de: 'Pasta in 30 Minuten', en: 'Pasta in 30 minutes', it: 'Primi in 30 minuti' },
    courses: ['course.first_course'],
    maxMinutes: 30,
  },
];

export type Matchable = {
  placeIds: readonly string[];
  course: string | null;
  ingredientIds: readonly string[];
  themeIds: readonly string[];
  minutes: number | null;
};

export const isWithin = (placeId: string, root: string): boolean =>
  placeId === root || placeId.startsWith(`${root}.`);

export function inCollection(rule: CollectionRule, item: Matchable): boolean {
  if (rule.themeId && item.themeIds.includes(rule.themeId)) return true;
  const { placeId, courses, ingredientIds, maxMinutes } = rule;
  // A rule that is only a theme has nothing else to match on.
  if (!placeId && !courses && !ingredientIds && !maxMinutes) return false;
  return (
    (!placeId || item.placeIds.some((id) => isWithin(id, placeId))) &&
    (!courses || (item.course !== null && courses.includes(item.course))) &&
    (!ingredientIds || ingredientIds.some((id) => item.ingredientIds.includes(id))) &&
    (!maxMinutes || (item.minutes !== null && item.minutes > 0 && item.minutes <= maxMinutes))
  );
}

/** Collections for `month`: the ones made for now first, out-of-season ones left out. */
export function collectionsFor(month: number): CollectionRule[] {
  const fits = COLLECTIONS.filter((rule) => !rule.months || rule.months.includes(month));
  return [...fits.filter((rule) => rule.months), ...fits.filter((rule) => !rule.months)];
}
