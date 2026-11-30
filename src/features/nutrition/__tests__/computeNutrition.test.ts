import { NUTRITION_SEED } from '@/db/seed/nutrition';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { scaleRecipe } from '@/features/scaling/scale';
import { computeNutrition, gramsOf, type NutritionInput, type Per100g } from '../computeNutrition';

const per100 = (kcal: number, proteinG = 0, fatG = 0, carbsG = 0): Per100g => ({
  kcal,
  proteinG,
  fatG,
  satFatG: 0,
  carbsG,
  sugarG: 0,
  fiberG: null,
  saltG: 0,
});
const plain = { densityGPerMl: null, avgUnitWeightG: null, defaultUnit: null };
const line = (overrides: Partial<NutritionInput>): NutritionInput => ({
  rawText: 'x',
  quantity: 100,
  unit: 'g',
  optional: false,
  ingredient: plain,
  nutrition: per100(100),
  ...overrides,
});

describe('gramsOf', () => {
  it.each([
    [{ quantity: 250, unit: 'g', ingredient: plain }, 250],
    [{ quantity: 1.5, unit: 'kg', ingredient: plain }, 1500],
    [{ quantity: 2, unit: 'tbsp', ingredient: { ...plain, densityGPerMl: 0.92 } }, 27.6],
    [{ quantity: 1, unit: 'cup', ingredient: { ...plain, densityGPerMl: 0.53 } }, 125.391765345],
    [{ quantity: 3, unit: 'pc', ingredient: { ...plain, avgUnitWeightG: 50 } }, 150],
    [{ quantity: 3, unit: null, ingredient: { ...plain, avgUnitWeightG: 50 } }, 150],
    [
      {
        quantity: 2,
        unit: 'clove',
        ingredient: { ...plain, avgUnitWeightG: 5, defaultUnit: 'clove' },
      },
      10,
    ],
  ])('%j -> %p g', (item, expected) => {
    expect(gramsOf(item)).toBeCloseTo(expected, 6);
  });

  it('weighs a pinch and a dash by kitchen convention', () => {
    expect(gramsOf({ quantity: 2, unit: 'pinch', ingredient: plain })).toBeCloseTo(0.8);
    expect(
      gramsOf({ quantity: 1, unit: 'dash', ingredient: { ...plain, densityGPerMl: 0.92 } }),
    ).toBeCloseTo(0.92);
  });

  it('does not guess weights it does not know', () => {
    expect(gramsOf({ quantity: 100, unit: 'ml', ingredient: plain })).toBeNull();
    expect(
      gramsOf({
        quantity: 1,
        unit: 'bunch',
        ingredient: { ...plain, avgUnitWeightG: 5, defaultUnit: 'clove' },
      }),
    ).toBeNull();
    expect(gramsOf({ quantity: null, unit: 'g', ingredient: plain })).toBeNull();
  });
});

describe('computeNutrition', () => {
  it('sums per recipe and divides per portion', () => {
    const result = computeNutrition(
      [
        line({ quantity: 200, nutrition: per100(100, 10, 5, 2) }),
        line({ quantity: 50, nutrition: per100(400, 0, 40, 0) }),
      ],
      2,
    );
    expect(result.perRecipe).toMatchObject({ kcal: 400, proteinG: 20, fatG: 30, carbsG: 4 });
    expect(result.perPortion).toMatchObject({ kcal: 200, proteinG: 10, fatG: 15, carbsG: 2 });
    expect(result.completeness).toBe(1);
  });

  it('treats missing nutrients as zero', () => {
    expect(computeNutrition([line({})], 1).perRecipe.fiberG).toBe(0);
  });

  it('leaves out optional and "to taste" items', () => {
    const result = computeNutrition(
      [line({}), line({ optional: true }), line({ unit: 'to_taste', quantity: null })],
      1,
    );
    expect(result.counted).toBe(1);
    expect(result.perRecipe.kcal).toBe(100);
  });

  it('counts an optional item when it is marked to include', () => {
    const result = computeNutrition(
      [line({}), line({ optional: true, includeInNutrition: true })],
      1,
    );
    expect(result.counted).toBe(2);
    expect(result.perRecipe.kcal).toBe(200);
  });

  it('reports what it could not count and why', () => {
    const result = computeNutrition(
      [
        line({ rawText: 'a' }),
        line({ rawText: 'b', ingredient: null }),
        line({ rawText: 'c', nutrition: null }),
        line({ rawText: 'd', quantity: null }),
        line({ rawText: 'e', unit: 'ml' }),
      ],
      4,
    );
    expect(result.missing).toEqual([
      { rawText: 'b', reason: 'notLinked' },
      { rawText: 'c', reason: 'noData' },
      { rawText: 'd', reason: 'noAmount' },
      { rawText: 'e', reason: 'unknownWeight' },
    ]);
    expect(result.completeness).toBeCloseTo(0.2);
  });

  it('is complete for a recipe without countable ingredients and guards servings', () => {
    expect(computeNutrition([], 4).completeness).toBe(1);
    expect(computeNutrition([line({})], 0).perPortion.kcal).toBe(100);
  });
});

describe('with the real ingredient data', () => {
  const ingredient = new Map(INGREDIENT_SEED.map((row) => [row.id, row]));
  const nutrition = new Map(NUTRITION_SEED.map((row) => [row.ingredientId, row]));
  const real = (id: string, quantity: number | null, unit: string | null): NutritionInput => ({
    rawText: id,
    quantity,
    unit,
    optional: false,
    ingredient: ingredient.get(id) ?? null,
    nutrition: nutrition.get(id) ?? null,
  });

  const carbonara = [
    real('spaghetti', 400, 'g'),
    real('guanciale', 150, 'g'),
    real('egg_yolk', 4, 'pc'),
    real('egg', 1, 'pc'),
    real('pecorino_romano', 60, 'g'),
    { ...real('black_pepper', null, 'to_taste') },
  ];

  it('gives plausible macros for a carbonara', () => {
    const { perPortion, completeness } = computeNutrition(carbonara, 4);
    expect(completeness).toBe(1);
    // 400 g pasta, 150 g guanciale, yolks, egg, 60 g pecorino for 4: about 2,645 kcal in total, so roughly 660 kcal each.
    expect(perPortion.kcal).toBeGreaterThan(620);
    expect(perPortion.kcal).toBeLessThan(700);
    expect(perPortion.proteinG).toBeGreaterThan(20);
    expect(perPortion.carbsG).toBeGreaterThan(60);
  });

  it('keeps macros per portion nearly constant when scaling servings', () => {
    const base = computeNutrition(carbonara, 4).perPortion.kcal;
    for (const servings of [2, 3, 6, 7, 8]) {
      const scaled = scaleRecipe(
        carbonara.map((item) => ({ ...item, scalingRule: 'linear' as const })),
        4,
        servings,
      ).map((item) => ({ ...item, quantity: item.scaled.quantity, unit: item.scaled.unit }));
      const kcal = computeNutrition(scaled, servings).perPortion.kcal;
      // Whole eggs and 5 g steps move the value a little, never much.
      expect(Math.abs(kcal - base) / base).toBeLessThan(0.06);
    }
  });

  it('measures spoons through density', () => {
    const { perRecipe } = computeNutrition([real('olive_oil', 2, 'tbsp')], 1);
    // 2 tbsp = 30 ml x 0.92 g/ml = 27.6 g of oil: about 248 kcal.
    expect(perRecipe.kcal).toBeCloseTo(248, -1);
  });
});
