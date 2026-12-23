import type { RecipeSummary } from '@/db/repositories/recipes';

import { groupVariants } from '../groupVariants';

const recipe = (id: string, extra: Partial<RecipeSummary> = {}): RecipeSummary => ({
  id,
  title: id.toUpperCase(),
  cuisine: null,
  course: null,
  tags: [],
  prepMin: null,
  cookMin: null,
  restMin: null,
  isFavorite: false,
  parentRecipeId: null,
  variantType: null,
  otherTitle: null,
  parentTitle: null,
  createdAt: 0,
  updatedAt: 0,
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
const variant = (id: string, parent: string) =>
  recipe(id, { parentRecipeId: parent, variantType: 'dietary', parentTitle: parent.toUpperCase() });

describe('groupVariants', () => {
  it('keeps one card per dish and counts the variants on it', () => {
    const entries = groupVariants([
      recipe('a'),
      variant('a1', 'a'),
      variant('a2', 'a'),
      recipe('b'),
    ]);
    expect(entries.map((entry) => [entry.recipe.id, entry.variantCount])).toEqual([
      ['a', 2],
      ['b', 0],
    ]);
  });

  it('counts variants of variants on the original', () => {
    const entries = groupVariants([recipe('a'), variant('a1', 'a'), variant('a11', 'a1')]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ variantCount: 2, variantOf: null });
  });

  it('shows a variant on its own when its original is hidden by a filter, and names it', () => {
    const entries = groupVariants([variant('a1', 'a'), recipe('b')]);
    expect(entries[0]).toMatchObject({ variantCount: 0, variantOf: 'A', isLoneVariant: false });
    expect(entries[1]).toMatchObject({ variantOf: null });
  });

  it('keeps a variant whose original was deleted, and marks it', () => {
    const entries = groupVariants([recipe('x', { variantType: 'personal' })]);
    expect(entries[0]).toMatchObject({ variantOf: null, isLoneVariant: true });
  });

  it('survives a loop in the data: every recipe still shows, in list order', () => {
    const entries = groupVariants([variant('a', 'b'), variant('b', 'a'), recipe('c')]);
    expect(entries.map((entry) => entry.recipe.id)).toEqual(['a', 'b', 'c']);
  });
});
