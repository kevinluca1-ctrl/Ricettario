import type { SuggestedIngredient } from '@/features/import/ai/ingredients';
import type { Catalog } from '@/features/import/mapDraft';

import { proposalsFromSuggestion, withoutExisting } from '../suggestIngredients';

const line = (name: string, extra: Partial<SuggestedIngredient> = {}): SuggestedIngredient => ({
  rawText: name,
  name,
  quantity: null,
  unit: null,
  unitText: null,
  preparation: null,
  optional: false,
  amountBasis: 'estimate',
  ...extra,
});

const catalog: Catalog = {
  ingredients: [
    {
      id: 'ing.spaghetti',
      names: { en: 'Spaghetti', de: 'Spaghetti', it: 'Spaghetti' },
      synonyms: {},
    },
  ],
  terms: [],
  places: [],
  themes: [],
};

describe('withoutExisting', () => {
  it('drops what the recipe has, in singular, plural or with a note', () => {
    const lines = [line('Egg'), line('Spaghetti'), line('Guanciale'), line('Black pepper')];
    const kept = withoutExisting(lines, ['eggs', 'spaghetti, cooked']);
    expect(kept.map((item) => item.name)).toEqual(['Guanciale', 'Black pepper']);
  });

  it('keeps a food only once and does not confuse a longer food with a shorter one', () => {
    const kept = withoutExisting(
      [line('Salt'), line('Salt'), line('Salted butter'), line('Pea')],
      ['Pepper', 'Peach'],
    );
    expect(kept.map((item) => item.name)).toEqual(['Salt', 'Salted butter', 'Pea']);
  });
});

describe('proposalsFromSuggestion', () => {
  it('places a name in the library and keeps amount, unit and where the amount comes from', () => {
    const proposals = proposalsFromSuggestion(
      [
        line('Spaghetti', {
          rawText: '320 g spaghetti',
          quantity: 320,
          unit: 'g',
          amountBasis: 'steps',
        }),
        line('Guanciale', { rawText: '150 g guanciale', quantity: 150, unit: 'g' }),
      ],
      { title: 'Carbonara', language: 'en', appLanguage: 'en', catalog },
    );
    expect(proposals).toHaveLength(2);
    expect(proposals[0]?.row).toMatchObject({
      ingredientId: 'ing.spaghetti',
      quantity: '320',
      unit: 'g',
    });
    expect(proposals[0]?.basis).toBe('steps');
    expect(proposals[1]?.row.ingredientId).toBeNull();
    expect(proposals[1]?.row).toMatchObject({ rawText: 'Guanciale', quantity: '150', unit: 'g' });
    expect(proposals[1]?.basis).toBe('estimate');
  });

  it('gives nothing for nothing', () => {
    expect(
      proposalsFromSuggestion([], { title: 'x', language: 'en', appLanguage: 'en', catalog }),
    ).toEqual([]);
  });
});
