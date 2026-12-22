/** @jest-environment node */
import { INGREDIENT_PARENTS } from '@/db/seed/parents';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';

import { SWAP_GROUPS, swapsAtHome, type SwapRules } from '../substitutes';

const TRAITS: Record<string, { flags: string[]; allergens: string[] }> = {
  butter: { flags: ['animal_origin', 'dairy'], allergens: ['milk'] },
  margarine: { flags: [], allergens: [] },
  bacon: { flags: ['animal_origin', 'meat'], allergens: [] },
  chickpeas: { flags: [], allergens: [] },
};
const rules = (extra: Partial<SwapRules> = {}): SwapRules => ({
  excludedFlags: new Set(),
  allergens: new Set(),
  traitsOf: (id) => TRAITS[id] ?? null,
  ...extra,
});

describe('swaps at home', () => {
  it('offers only what is at home', () => {
    expect(swapsAtHome('kidney_beans', new Set(['chickpeas']), rules())).toEqual([
      { ingredientId: 'chickpeas', sameAmount: true },
    ]);
    expect(swapsAtHome('kidney_beans', new Set(), rules())).toEqual([]);
    expect(swapsAtHome('saffron', new Set(['chickpeas']), rules())).toEqual([]);
  });

  it('never breaks a diet the recipe fits, and never brings in an allergen', () => {
    const home = new Set(['butter']);
    expect(swapsAtHome('margarine', home, rules())).toEqual([]);
    expect(swapsAtHome('margarine', home, rules({ allergens: new Set(['milk']) }))).toHaveLength(1);
    expect(
      swapsAtHome(
        'margarine',
        home,
        rules({ allergens: new Set(['milk']), excludedFlags: new Set(['animal_origin']) }),
      ),
    ).toEqual([]);
  });

  it('knows every food it names', () => {
    const ids = new Set(INGREDIENT_SEED.map((item) => item.id));
    const named = [...SWAP_GROUPS.flat(), ...[...INGREDIENT_PARENTS].flat()];
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
  });
});
