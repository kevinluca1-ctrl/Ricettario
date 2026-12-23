/** @jest-environment node */
import type { RecipeSummary } from '@/db/repositories/recipes';

import {
  applyQuickFilter,
  NO_QUICK_FILTER,
  sortRecipes,
  totalMinutes,
  type CookMap,
} from '../sortRecipes';

const recipe = (id: string, extra: Partial<RecipeSummary> = {}): RecipeSummary => ({
  id,
  title: id,
  cuisine: null,
  course: null,
  tags: [],
  prepMin: null,
  cookMin: null,
  restMin: null,
  isFavorite: false,
  parentRecipeId: null,
  variantType: null,
  createdAt: 0,
  updatedAt: 0,
  otherTitle: null,
  parentTitle: null,
  coverUri: null,
  coverThumbUri: null,
  coverWidth: null,
  coverHeight: null,
  coverCropX: null,
  coverCropY: null,
  coverCropW: null,
  coverCropH: null,
  ...extra,
});
const ids = (list: RecipeSummary[]) => list.map((item) => item.id);

describe('sorting', () => {
  const list = [
    recipe('b', { createdAt: 5, updatedAt: 9, cookMin: 40 }),
    recipe('a', { createdAt: 9, updatedAt: 1, cookMin: 10, prepMin: 5, isFavorite: true }),
    recipe('c', { createdAt: 1, updatedAt: 5 }),
  ];

  it('sorts by title, newest, last edited and quickest, with no time last', () => {
    expect(ids(sortRecipes(list, 'title'))).toEqual(['a', 'b', 'c']);
    expect(ids(sortRecipes(list, 'recent'))).toEqual(['a', 'b', 'c']);
    expect(ids(sortRecipes(list, 'edited'))).toEqual(['b', 'c', 'a']);
    expect(ids(sortRecipes(list, 'quickest'))).toEqual(['a', 'b', 'c']);
  });

  it('puts favourites first by default and sorts the titles without case', () => {
    expect(
      ids(sortRecipes([recipe('b'), recipe('A', { isFavorite: true }), recipe('a')], 'favorites')),
    ).toEqual(['A', 'a', 'b']);
    expect(ids(sortRecipes([recipe('b'), recipe('Ä'), recipe('a')], 'title'))[2]).toBe('b');
  });

  it('follows the relevance order, and falls back without one', () => {
    expect(ids(sortRecipes(list, 'relevance', ['c', 'a']))).toEqual(['c', 'a', 'b']);
    expect(ids(sortRecipes(list, 'relevance'))).toEqual(['a', 'b', 'c']);
  });

  it('never changes the list it was given', () => {
    const copy = [...list];
    sortRecipes(list, 'quickest');
    expect(list).toEqual(copy);
  });
});

describe('quick filters', () => {
  const list = [
    recipe('fav', { isFavorite: true, cookMin: 20 }),
    recipe('photo', { coverUri: 'x.jpg', cookMin: 60 }),
    recipe('none'),
  ];
  it('adds up the time and knows when there is none', () => {
    expect(totalMinutes(recipe('x', { prepMin: 10, restMin: 5 }))).toBe(15);
    expect(totalMinutes(recipe('x'))).toBeNull();
  });
  it('filters by favourite, photo and time; a recipe without time never passes a limit', () => {
    expect(ids(applyQuickFilter(list, NO_QUICK_FILTER))).toEqual(['fav', 'photo', 'none']);
    expect(ids(applyQuickFilter(list, { ...NO_QUICK_FILTER, favorite: true }))).toEqual(['fav']);
    expect(ids(applyQuickFilter(list, { ...NO_QUICK_FILTER, photo: true }))).toEqual(['photo']);
    expect(ids(applyQuickFilter(list, { ...NO_QUICK_FILTER, maxMinutes: 30 }))).toEqual(['fav']);
  });
});

describe('what is at home', () => {
  const list = [recipe('a'), recipe('b'), recipe('c'), recipe('d')];
  const cook: CookMap = new Map([
    ['a', { total: 4, missing: 2 }],
    ['b', { total: 3, missing: 0 }],
    ['c', { total: 5, missing: 1 }],
    ['d', { total: 0, missing: 0 }],
  ]);
  it('sorts the recipes with the least missing first, empty ones last', () => {
    expect(ids(sortRecipes(list, 'athome', null, cook))).toEqual(['b', 'c', 'a', 'd']);
  });
  it('filters to recipes with everything at home', () => {
    expect(ids(applyQuickFilter(list, { ...NO_QUICK_FILTER, atHome: true }, cook))).toEqual(['b']);
    expect(ids(applyQuickFilter(list, { ...NO_QUICK_FILTER, atHome: true }))).toEqual([]);
  });
});
