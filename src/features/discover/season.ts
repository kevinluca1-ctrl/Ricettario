// What is in season (F34): the usual months of the open-air harvest in Germany and Italy, for
// home cooks. Stored goods (winter apples, potatoes in March) are left out on purpose: the list
// says what is freshly harvested. Months vary by region and year. Pure data and lookup.
export const SEASON_COUNTRIES = ['de', 'it'] as const;
export type SeasonCountry = (typeof SEASON_COUNTRIES)[number];

const range = (from: number, to: number): number[] => {
  const months: number[] = [];
  for (let month = from; ; month = month === 12 ? 1 : month + 1) {
    months.push(month);
    if (month === to) return months;
  }
};

type Row = readonly [
  food: string,
  de: readonly [number, number] | null,
  it: readonly [number, number] | null,
];

const ROWS: readonly Row[] = [
  ['asparagus_white', [4, 6], [4, 6]],
  ['asparagus_green', [4, 6], [3, 6]],
  ['wild_garlic', [3, 5], [3, 5]],
  ['radish', [4, 10], [3, 10]],
  ['spinach', [4, 11], [10, 5]],
  ['chard', [6, 10], [4, 11]],
  ['lettuce', [5, 10], [3, 11]],
  ['arugula', [5, 10], [3, 11]],
  ['lambs_lettuce', [10, 3], [10, 3]],
  ['endive', [9, 12], [10, 3]],
  ['radicchio', [8, 11], [10, 3]],
  ['kohlrabi', [5, 10], [4, 11]],
  ['peas', [6, 8], [4, 6]],
  ['fava_beans_fresh', [6, 8], [4, 6]],
  ['green_beans', [7, 10], [6, 9]],
  ['artichoke', null, [11, 5]],
  ['zucchini', [6, 10], [5, 10]],
  ['cucumber', [6, 9], [5, 9]],
  ['tomato', [7, 10], [6, 10]],
  ['cherry_tomato', [7, 10], [6, 10]],
  ['bell_pepper', [8, 10], [6, 10]],
  ['eggplant', [8, 10], [6, 10]],
  ['corn', [8, 10], [7, 9]],
  ['broccoli', [6, 11], [10, 4]],
  ['cauliflower', [6, 11], [10, 4]],
  ['broccoli_rabe', null, [11, 3]],
  ['fennel', [6, 11], [10, 5]],
  ['celery', [7, 11], [9, 4]],
  ['celeriac', [9, 11], [10, 3]],
  ['carrot', [6, 11], [5, 11]],
  ['beetroot', [7, 11], [6, 11]],
  ['potato', [6, 10], [5, 9]],
  ['onion', [7, 10], [5, 9]],
  ['garlic', [7, 9], [6, 8]],
  ['leek', [7, 3], [9, 4]],
  ['pumpkin', [9, 11], [9, 12]],
  ['white_cabbage', [6, 11], [10, 3]],
  ['red_cabbage', [8, 11], [10, 3]],
  ['savoy_cabbage', [6, 2], [10, 3]],
  ['kale', [11, 2], [11, 2]],
  ['black_kale', null, [11, 3]],
  ['brussels_sprouts', [10, 2], [10, 2]],
  ['parsnip', [10, 3], null],
  ['turnip', [5, 11], [10, 3]],
  ['horseradish', [10, 2], [10, 2]],
  ['chanterelle', [7, 10], [6, 10]],
  ['porcini', [8, 10], [8, 11]],
  ['chestnuts', [10, 11], [10, 11]],
  ['strawberry', [5, 7], [4, 6]],
  ['raspberry', [6, 9], [6, 9]],
  ['blueberry', [7, 9], [6, 8]],
  ['cherry', [6, 8], [5, 7]],
  ['sour_cherry', [7, 8], [6, 7]],
  ['apricot', [7, 8], [6, 7]],
  ['peach', [8, 9], [6, 9]],
  ['plum', [7, 10], [7, 9]],
  ['apple', [8, 11], [8, 11]],
  ['pear', [8, 11], [8, 11]],
  ['quince', [9, 11], [9, 11]],
  ['grape', [9, 10], [8, 10]],
  ['fig', null, [6, 9]],
  ['melon', null, [6, 9]],
  ['watermelon', null, [6, 9]],
  ['pomegranate', null, [10, 12]],
  ['orange', null, [11, 5]],
  ['mandarin', null, [11, 2]],
  ['lemon', null, [10, 6]],
];

export type SeasonFood = { ingredientId: string; months: readonly number[]; isLast: boolean };

const TABLE: Readonly<Record<SeasonCountry, ReadonlyMap<string, readonly number[]>>> = {
  de: new Map(ROWS.flatMap(([food, de]) => (de ? [[food, range(de[0], de[1])]] : []))),
  it: new Map(ROWS.flatMap(([food, , it]) => (it ? [[food, range(it[0], it[1])]] : []))),
};

/** Foods harvested in `month` (1 to 12). `isLast`: this is the last month of the season. */
export function inSeason(country: SeasonCountry, month: number): SeasonFood[] {
  return [...TABLE[country]]
    .filter(([, months]) => months.includes(month))
    .map(([ingredientId, months]) => ({
      ingredientId,
      months,
      isLast: months[months.length - 1] === month,
    }));
}

export const SEASON_FOODS: readonly string[] = ROWS.map(([food]) => food);
