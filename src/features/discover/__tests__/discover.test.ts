/** @jest-environment node */
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { DISH_SEED } from '@/db/seed/dishes';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { PLACE_SEED } from '@/db/seed/places';
import { TERM_SEED } from '@/db/seed/terms';
import { THEME_SEED } from '@/db/seed/themes';
import { ideasRequestSchema, suggestIdeas } from '@/features/import/ai/ideas';
import { learnRequestSchema, learnSystemPrompt, writeLearnCard } from '@/features/import/ai/learn';

import { COLLECTIONS, collectionsFor, inCollection, isWithin } from '../collections';
import { inSeason, SEASON_FOODS } from '../season';
import { dishesTonight, recipesTonight } from '../tonight';

const foods = new Set(INGREDIENT_SEED.map((row) => row.id));

describe('season calendar', () => {
  it('names only known foods, once each', () => {
    expect(SEASON_FOODS.filter((id) => !foods.has(id))).toEqual([]);
    expect(new Set(SEASON_FOODS).size).toBe(SEASON_FOODS.length);
  });

  it('knows seasons over the turn of the year and the last month', () => {
    const ids = (country: 'de' | 'it', month: number) =>
      inSeason(country, month).map((food) => food.ingredientId);
    expect(ids('de', 1)).toContain('kale');
    expect(ids('de', 5)).toContain('asparagus_white');
    expect(ids('de', 12)).not.toContain('tomato');
    expect(ids('it', 1)).toContain('artichoke');
    expect(ids('de', 1)).not.toContain('orange');
    expect(inSeason('de', 6).find((f) => f.ingredientId === 'asparagus_white')?.isLast).toBe(true);
    for (let month = 1; month <= 12; month++) {
      expect(inSeason('de', month).length).toBeGreaterThan(3);
      expect(inSeason('it', month).length).toBeGreaterThan(3);
    }
  });
});

describe('collections', () => {
  const asItem = (dish: (typeof DISH_SEED)[number]) => ({
    placeIds: dish.placeId ? [dish.placeId] : [],
    course: dish.course,
    ingredientIds: dish.keyIngredientIds,
    themeIds: [],
    minutes: (dish.prepMin ?? 0) + (dish.cookMin ?? 0) || null,
  });

  it('point at things that exist and hold dishes', () => {
    const places = new Set(PLACE_SEED.map((row) => row.id));
    const themes = new Set(THEME_SEED.map((row) => row.id));
    const terms = new Set(TERM_SEED.map((row) => row.id));
    for (const rule of COLLECTIONS) {
      if (rule.placeId) expect(places).toContain(rule.placeId);
      if (rule.themeId) expect(themes).toContain(rule.themeId);
      expect((rule.courses ?? []).filter((id) => !terms.has(id))).toEqual([]);
      expect((rule.ingredientIds ?? []).filter((id) => !foods.has(id))).toEqual([]);
      expect(Object.keys(glyphs)).toContain(rule.icon);
      if (rule.placeId || rule.courses || rule.ingredientIds) {
        const dishes = DISH_SEED.filter((dish) => inCollection(rule, asItem(dish)));
        expect([rule.id, dishes.length >= 3]).toEqual([rule.id, true]);
      }
    }
  });

  it('puts the ones made for the month first', () => {
    const december = collectionsFor(12).map((rule) => rule.id);
    expect(december).toContain('christmas');
    expect(december).not.toContain('tomato_summer');
    expect(december.indexOf('christmas')).toBeLessThan(december.indexOf('roman_cuisine'));
  });

  it('does not take a place for its neighbour', () => {
    expect(isWithin('it.sardegna.gallura', 'it.sardegna')).toBe(true);
    expect(isWithin('it.sardegna2', 'it.sardegna')).toBe(false);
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
