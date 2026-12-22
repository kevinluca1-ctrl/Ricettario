/** @jest-environment node */
import type { PlaceRow } from '@/db/repositories/atlas';
import type { Matchable } from '@/features/discover/collections';
import { recipesTonight } from '@/features/discover/tonight';

import { cookingLanguagesFirst, fromHome } from '../home';

const at = (...placeIds: string[]): { match: Matchable } => ({
  match: {
    placeIds,
    cuisine: null,
    dietIds: [],
    course: null,
    ingredientIds: [],
    themeIds: [],
    minutes: null,
  },
});
const countries = [
  { id: 'it', isoCode: 'IT' },
  { id: 'gr', isoCode: 'GR' },
] as PlaceRow[];

describe('from home', () => {
  const dishes = [at('it', 'it.sardegna'), at('it', 'it.lazio')];
  const home = (originCountry: string | null, originPlaceId: string | null) =>
    fromHome({ originCountry, originPlaceId }, countries, [], dishes);

  it('takes the region, else the country, else nothing', () => {
    expect(home('IT', 'it.sardegna')).toMatchObject({ placeId: 'it.sardegna' });
    expect(home('IT', 'it.sardegna')?.dishes).toHaveLength(1);
    expect(home('IT', 'it.molise')).toMatchObject({ placeId: 'it' });
    expect(home('GR', null)).toBeNull();
    expect(home('BR', null)).toBeNull();
    expect(home(null, null)).toBeNull();
  });
});

it('cooking languages come first', () => {
  expect(cookingLanguagesFirst(['de', 'en', 'it'], ['it'])).toEqual(['it', 'de', 'en']);
  expect(cookingLanguagesFirst(['de', 'en', 'it'], [])).toEqual(['de', 'en', 'it']);
});

it('a favourite cuisine wins only among equals', () => {
  const cook = new Map([
    ['a', { missing: 1, total: 9 }],
    ['b', { missing: 1, total: 3 }],
    ['c', { missing: 0, total: 2 }],
  ]) as unknown as Parameters<typeof recipesTonight>[1];
  const list = recipesTonight([{ id: 'a' }, { id: 'b' }, { id: 'c' }], cook, {
    liked: (recipe) => recipe.id === 'b',
  });
  expect(list.map((entry) => entry.recipe.id)).toEqual(['c', 'b', 'a']);
});
