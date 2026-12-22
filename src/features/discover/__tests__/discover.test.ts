/** @jest-environment node */
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { DISH_SEED } from '@/db/seed/dishes';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { TERM_SEED } from '@/db/seed/terms';
import { THEME_SEED } from '@/db/seed/themes';
import { ideasRequestSchema, suggestIdeas } from '@/features/import/ai/ideas';
import { learnRequestSchema, learnSystemPrompt, writeLearnCard } from '@/features/import/ai/learn';

import {
  COLLECTIONS,
  CUISINE_MIN,
  cuisineCollection,
  inCollection,
  type CollectionRule,
} from '../collections';
import {
  calendarFor,
  inSeason,
  quickCountries,
  SEASON_COUNTRIES,
  SEASON_FOODS,
  seasonOf,
  type SeasonCountry,
} from '../season';
import { DISCOVER_SECTIONS, orderSections, pageOf } from '../sections';
import { overlaps, pickTiles, TILE_COUNT, weekOf } from '../tiles';
import { dishesTonight, recipesTonight } from '../tonight';

const foods = new Set(INGREDIENT_SEED.map((row) => row.id));

describe('season calendar', () => {
  it('names only known foods, once each', () => {
    expect(SEASON_FOODS.filter((id) => !foods.has(id))).toEqual([]);
    expect(new Set(SEASON_FOODS).size).toBe(SEASON_FOODS.length);
  });

  it('knows seasons over the turn of the year and the last month', () => {
    const ids = (country: SeasonCountry, month: number) =>
      inSeason(country, month).map((food) => food.ingredientId);
    expect(ids('de', 1)).toContain('kale');
    expect(ids('de', 5)).toContain('asparagus_white');
    expect(ids('de', 12)).not.toContain('tomato');
    expect(ids('it', 1)).toContain('artichoke');
    expect(ids('de', 1)).not.toContain('orange');
    expect(ids('es', 1)).toContain('orange');
    expect(inSeason('de', 6).find((f) => f.ingredientId === 'asparagus_white')?.isLast).toBe(true);
    for (const country of SEASON_COUNTRIES) {
      for (let month = 1; month <= 12; month++) {
        expect([country, month, inSeason(country, month).length > 0]).toEqual([
          country,
          month,
          true,
        ]);
      }
    }
  });

  it('reads seasons in two parts, and none for the whole year', () => {
    expect(seasonOf('at', 'spinach')).toEqual([4, 5, 6, 7, 9, 10, 11]);
    expect(seasonOf('fr', 'raspberry')).toEqual([6, 7, 8, 10]);
    expect(seasonOf('gr', 'kale')).toEqual([]);
    for (const country of SEASON_COUNTRIES)
      for (const food of SEASON_FOODS) {
        const months = seasonOf(country, food);
        expect(new Set(months).size).toBe(months.length);
        expect(months.length).toBeLessThan(12);
        expect(months.every((month) => month >= 1 && month <= 12)).toBe(true);
      }
  });

  it('starts where the user lives, and says when it is only a neighbour', () => {
    expect(calendarFor('ES')).toEqual({ country: 'es', exact: true });
    expect(calendarFor('PT')).toEqual({ country: 'es', exact: false });
    expect(calendarFor('PL')).toEqual({ country: 'de', exact: false });
    expect(calendarFor('JP')).toEqual({ country: 'de', exact: false });
    expect(calendarFor(null)).toEqual({ country: 'de', exact: true });
  });

  it('keeps three quick buttons, always with the one shown', () => {
    expect(quickCountries('es', 'es', [])).toEqual(['es']);
    expect(quickCountries('it', 'es', ['it', 'fr', 'de'])).toEqual(['es', 'it', 'fr']);
    expect(quickCountries('gb', 'es', ['it', 'fr'])).toEqual(['es', 'it', 'gb']);
  });
});

describe('collections', () => {
  const asItem = (dish: (typeof DISH_SEED)[number]) => ({
    placeIds: dish.placeId ? [dish.placeId] : [],
    cuisine: dish.cuisine,
    course: dish.course,
    ingredientIds: dish.keyIngredientIds,
    themeIds: dish.themeIds,
    minutes: (dish.prepMin ?? 0) + (dish.cookMin ?? 0) || null,
    dietIds: [],
  });
  const cuisines = TERM_SEED.filter((term) => term.kind === 'cuisine').map(cuisineCollection);
  const entries = [...COLLECTIONS, ...cuisines]
    .map((rule) => ({
      rule,
      items: new Set(
        DISH_SEED.filter((dish) => inCollection(rule, asItem(dish))).map((dish) => dish.id),
      ),
    }))
    .filter(({ rule, items }) => rule.group !== 'cuisine' || items.size >= CUISINE_MIN);
  const none = { pinned: [], hidden: [], favourites: [] };

  it('point at things that exist and hold dishes', () => {
    const themes = new Set(THEME_SEED.map((row) => row.id));
    const terms = new Set(TERM_SEED.map((row) => row.id));
    for (const { rule, items } of entries) {
      if (rule.themeId) expect(themes).toContain(rule.themeId);
      expect((rule.courses ?? []).filter((id) => !terms.has(id))).toEqual([]);
      expect((rule.ingredientIds ?? []).filter((id) => !foods.has(id))).toEqual([]);
      expect(Object.keys(glyphs)).toContain(rule.icon);
      expect([rule.id, items.size >= 6]).toEqual([rule.id, true]);
    }
  });

  it('never hold the same dishes under two names', () => {
    const same: string[] = [];
    entries.forEach((a, index) => {
      for (const b of entries.slice(index + 1)) {
        const shared = [...a.items].filter((id) => b.items.has(id)).length;
        const all = new Set([...a.items, ...b.items]).size;
        if (shared * 2 > all) same.push(`${a.rule.id} ${b.rule.id}`);
      }
    });
    expect(same).toEqual([]);
  });

  it('show six different tiles in every month and week', () => {
    for (let month = 1; month <= 12; month++) {
      for (let week = 2900; week < 2920; week++) {
        const tiles = pickTiles(entries, { ...none, month, week });
        expect(tiles).toHaveLength(TILE_COUNT);
        tiles.forEach((a, index) => {
          for (const b of tiles.slice(index + 1)) expect(overlaps(a.items, b.items)).toBe(false);
          if (a.rule.months) expect(a.rule.months).toContain(month);
        });
      }
    }
  });

  it('change with the week but not within it', () => {
    const ids = (week: number) =>
      pickTiles(entries, { ...none, month: 5, week }).map(({ rule }) => rule.id);
    expect(ids(2900)).toEqual(ids(2900));
    expect(new Set([1, 2, 3, 4, 5].map((n) => ids(2900 + n).join())).size).toBeGreaterThan(2);
    expect(weekOf(new Date(2026, 11, 20, 23)) + 1).toBe(weekOf(new Date(2026, 11, 21, 1)));
    expect(weekOf(new Date(2026, 11, 21))).toBe(weekOf(new Date(2026, 11, 27)));
  });

  it('bring up only favourite cuisines for someone who has some', () => {
    const favourites = ['cuisine.thai', 'cuisine.greek'];
    for (let week = 2900; week < 2950; week++) {
      const shown = pickTiles(entries, { ...none, favourites, month: 6, week })
        .filter(({ rule }) => rule.group === 'cuisine')
        .map(({ rule }) => rule.id);
      expect([...shown].sort()).toEqual(['cuisine.greek', 'cuisine.thai']);
    }
  });

  it('keep pinned ones first, whatever they hold, and never show hidden ones', () => {
    const mine: CollectionRule = {
      id: 'own',
      group: 'mine',
      icon: 'bookmark-outline',
      names: { de: 'Meine', en: 'Mine', it: 'Mia' },
      recipeIds: [],
    };
    const all = [...entries, { rule: mine, items: new Set<string>() }];
    const tiles = pickTiles(all, {
      ...none,
      pinned: ['own', 'cuisine.german', 'gone'],
      hidden: ['christmas'],
      month: 12,
      week: 2970,
    }).map(({ rule }) => rule.id);
    expect(tiles.slice(0, 2)).toEqual(['own', 'cuisine.german']);
    expect(tiles).toHaveLength(TILE_COUNT);
    expect(tiles).not.toContain('christmas');
    expect(
      pickTiles(all, { ...none, month: 12, week: 2970 }).map(({ rule }) => rule.id),
    ).not.toContain('own');
  });

  it('give every cuisine of the library at least ten dishes', () => {
    const mixed = ['cuisine.mediterranean', 'cuisine.international', 'cuisine.fusion'];
    const thin = cuisines
      .filter((rule) => !mixed.includes(rule.id))
      .map((rule) => [rule.id, DISH_SEED.filter((dish) => dish.cuisine === rule.id).length])
      .filter(([, count]) => Number(count) < 10);
    expect(thin).toEqual([]);
  });

  it('hold every line of an own rule, or only the picked recipes', () => {
    const base = { id: 'x', group: 'mine', icon: '', names: { de: '', en: '', it: '' } } as const;
    const item = {
      placeIds: [],
      cuisine: 'cuisine.thai',
      course: 'course.soup',
      ingredientIds: ['shrimp'],
      themeIds: [],
      minutes: 30,
      dietIds: ['low_salt'],
    };
    expect(inCollection({ ...base, cuisines: ['cuisine.thai'], maxMinutes: 30 }, item)).toBe(true);
    expect(inCollection({ ...base, cuisines: ['cuisine.thai'], maxMinutes: 15 }, item)).toBe(false);
    expect(inCollection({ ...base, dietIds: ['low_salt', 'vegan'] }, item)).toBe(false);
    expect(inCollection({ ...base, maxMinutes: 30 }, { ...item, minutes: null })).toBe(false);
    expect(inCollection({ ...base, recipeIds: ['r1'] }, item, 'r1')).toBe(true);
    expect(inCollection({ ...base, recipeIds: ['r1'] }, item)).toBe(false);
    expect(inCollection(base, item)).toBe(false);
  });
});

describe('sections', () => {
  it('keep the order, drop unknown ones and add new ones at their place', () => {
    expect(orderSections([])).toEqual(DISCOVER_SECTIONS);
    expect(orderSections(['atlas', 'gone', 'season', 'atlas'])).toEqual([
      'tonight',
      'home',
      'atlas',
      'collections',
      'season',
    ]);
    const own = ['atlas', 'collections', 'season', 'home', 'tonight'];
    expect(orderSections(own)).toEqual(own);
  });

  it('show the next ideas and start again at the end', () => {
    const list = [1, 2, 3, 4, 5];
    expect([0, 1, 2, 3].map((page) => pageOf(list, page, 2))).toEqual([
      [1, 2],
      [3, 4],
      [5],
      [1, 2],
    ]);
    expect(pageOf([1], 7, 2)).toEqual([1]);
    expect(pageOf([], 7, 2)).toEqual([]);
  });
});

describe('tonight', () => {
  it('lists recipes that are nearly at home, fewest to buy first', () => {
    const cook = new Map([
      ['a', { total: 5, missing: 2 }],
      ['b', { total: 4, missing: 0 }],
      ['c', { total: 9, missing: 6 }],
      ['d', { total: 2, missing: 2 }],
    ]);
    const list = recipesTonight([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], cook);
    expect(list.map((entry) => entry.recipe.id)).toEqual(['b', 'a']);
  });

  it('counts a kind of a food and wants half of the key foods', () => {
    const dishes = [
      { id: 'x', keyIngredientIds: ['onion', 'potato', 'saffron'] },
      { id: 'y', keyIngredientIds: ['onion', 'saffron', 'clams'] },
    ];
    const ideas = dishesTonight(dishes, new Set(['red_onion', 'potato']));
    expect(ideas).toEqual([{ dish: dishes[0], have: ['onion', 'potato'], missing: ['saffron'] }]);
  });
});

describe('AI modes of Discover', () => {
  it('drops foods the user does not have from an idea', async () => {
    const request = ideasRequestSchema.parse({ foods: ['Eier', 'Speck'], diets: ['Keto'] });
    const result = await suggestIdeas(request, async (system) => {
      expect(system).toContain('must fit: Keto');
      return '{"ideas":[{"name":"Carbonara","uses":["eier","Safran"],"missing":["Spaghetti"]}]}';
    });
    expect(result.ok && result.ideas[0]?.uses).toEqual(['eier']);
  });

  it('asks again when a card is too long or holds a link, and gives no sources', async () => {
    const request = learnRequestSchema.parse({ subject: 'place', name: 'Gallura' });
    expect(learnSystemPrompt(request)).toContain('No sources');
    const answers = [
      JSON.stringify({ text: 'word '.repeat(200), confidence: 'high' }),
      JSON.stringify({ text: `${'word '.repeat(50)}`, confidence: 'high' }),
    ];
    const result = await writeLearnCard(request, async () => answers.shift() ?? '');
    expect(result.ok).toBe(true);
    expect(answers).toEqual([]);
    const unknown = await writeLearnCard(request, async () => '{"unknown":true}');
    expect(unknown).toEqual({ ok: false, reason: 'not_known' });
  });
});
