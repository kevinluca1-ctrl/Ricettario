import { summarizeUsage, typicalAmount, type UsageLine } from '../ingredientUsage';

const line = (patch: Partial<UsageLine>): UsageLine => ({
  quantity: null,
  unit: null,
  preparation: null,
  servings: 4,
  ...patch,
});

describe('summarizeUsage', () => {
  it('returns null without lines', () => {
    expect(summarizeUsage([])).toBeNull();
  });

  it('takes the most used unit and the median amount per serving in it', () => {
    const usage = summarizeUsage([
      line({ quantity: 400, unit: 'g', servings: 4 }), // 100
      line({ quantity: 150, unit: 'g', servings: 2 }), // 75
      line({ quantity: 1, unit: 'kg', servings: 4 }),
      line({ quantity: 500, unit: 'g', servings: 4 }), // 125
    ]);
    expect(usage).toMatchObject({ unit: 'g', perServing: 100, lines: 4 });
  });

  it('uses the mean of the two middle values for an even count', () => {
    const usage = summarizeUsage([
      line({ quantity: 2, unit: 'clove', servings: 2 }), // 1
      line({ quantity: 4, unit: 'clove', servings: 2 }), // 2
    ]);
    expect(usage?.perServing).toBe(1.5);
  });

  it('keeps the first seen unit on a tie', () => {
    const usage = summarizeUsage([
      line({ quantity: 1, unit: 'tbsp' }),
      line({ quantity: 10, unit: 'ml' }),
    ]);
    expect(usage?.unit).toBe('tbsp');
  });

  it('works with plain counts and skips lines without amount or servings', () => {
    const usage = summarizeUsage([
      line({ quantity: 2, servings: 2 }),
      line({ quantity: null }),
      line({ quantity: 3, servings: 0 }),
    ]);
    expect(usage).toMatchObject({ unit: null, perServing: 1 });
  });

  it('suggests no amount for to taste, pinch and dash', () => {
    expect(summarizeUsage([line({ quantity: 1, unit: 'pinch' })])).toMatchObject({
      unit: 'pinch',
      perServing: null,
    });
    expect(summarizeUsage([line({ unit: 'to_taste' })])?.perServing).toBeNull();
  });

  it('lists preparations by use, case-insensitive, in the first spelling seen', () => {
    const usage = summarizeUsage([
      line({ preparation: 'finely chopped' }),
      line({ preparation: 'diced' }),
      line({ preparation: 'Finely chopped ' }),
      line({ preparation: '  ' }),
      line({ preparation: 'grated' }),
      line({ preparation: 'sliced' }),
      line({ preparation: 'diced' }),
    ]);
    expect(usage?.preparations).toEqual(['finely chopped', 'diced', 'grated']);
  });
});

describe('typicalAmount', () => {
  const usage = (perServing: number | null, unit: string | null) => ({
    unit,
    perServing,
    preparations: [],
    lines: 1,
  });

  it('scales to the servings and rounds for the kitchen', () => {
    expect(typicalAmount(usage(83.3, 'g'), 3)).toEqual({ quantity: 250, unit: 'g' });
    expect(typicalAmount(usage(83.3, 'g'), 1)).toEqual({ quantity: 85, unit: 'g' });
    expect(typicalAmount(usage(300, 'g'), 4)).toEqual({ quantity: 1.2, unit: 'kg' });
    expect(typicalAmount(usage(0.375, 'tbsp'), 4)).toEqual({ quantity: 1.5, unit: 'tbsp' });
    expect(typicalAmount(usage(2, 'oz'), 2)).toEqual({ quantity: 4, unit: 'oz' });
  });

  it('gives whole pieces, and half a piece only below one', () => {
    expect(typicalAmount(usage(0.5, null), 3)).toEqual({ quantity: 2, unit: null });
    expect(typicalAmount(usage(1.5, 'clove'), 4)).toEqual({ quantity: 6, unit: 'clove' });
    expect(typicalAmount(usage(0.125, 'pc'), 4)).toEqual({ quantity: 0.5, unit: 'pc' });
  });

  it('suggests nothing without an amount or valid servings', () => {
    expect(typicalAmount(null, 4)).toBeNull();
    expect(typicalAmount(usage(null, 'pinch'), 4)).toBeNull();
    expect(typicalAmount(usage(100, 'g'), 0)).toBeNull();
    expect(typicalAmount(usage(100, 'g'), Number.NaN)).toBeNull();
  });
});
