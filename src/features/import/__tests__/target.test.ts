import { targetFrom, targetParams, translationLanguages, variantLink } from '../target';

const exists = (id: string) => id === 'r1';

describe('import target', () => {
  it.each([
    { kind: 'variant', of: 'r1', variantType: 'dietary', summary: 'vegan' },
    { kind: 'translation', of: 'r1', to: 'it' },
    { kind: 'recipe' },
  ] as const)('comes back from the address of a screen: %j', (target) => {
    expect(targetFrom(targetParams(target), exists)).toEqual(target);
  });
  it('is a new recipe when the recipe is gone or something is missing', () => {
    expect(targetFrom({ target: 'variant', of: 'gone' }, exists)).toEqual({ kind: 'recipe' });
    expect(targetFrom({ target: 'translation', of: 'r1', to: 'xx' }, exists)).toEqual({
      kind: 'recipe',
    });
    expect(targetFrom({}, exists)).toEqual({ kind: 'recipe' });
  });
  it('links only a variant to its original', () => {
    expect(
      variantLink({ kind: 'variant', of: 'r1', variantType: 'regional', summary: ' ' }),
    ).toEqual({ parentRecipeId: 'r1', variantType: 'regional', variantSummary: null });
    expect(variantLink({ kind: 'recipe' })).toEqual({});
  });
  it('offers every language but the original, the one of the app first', () => {
    expect(translationLanguages('it', 'en')).toEqual(['en', 'de']);
    expect(translationLanguages(null, 'it')[0]).toBe('it');
  });
});
