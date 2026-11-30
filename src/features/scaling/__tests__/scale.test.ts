import type { ScalingRule } from '@/db/schema/types';
import { scaleFactor, scaleIngredient, scaleQuantity, scaleRecipe } from '../scale';

const ing = (
  quantity: number | null,
  unit: string | null,
  scalingRule: ScalingRule = 'linear',
) => ({
  quantity,
  unit,
  scalingRule,
});
const scaled = (
  quantity: number | null,
  unit: string | null,
  factor: number,
  rule: ScalingRule = 'linear',
) => scaleIngredient(ing(quantity, unit, rule), factor);

describe('scaleFactor', () => {
  it('divides target by base servings and ignores invalid input', () => {
    expect(scaleFactor(4, 7)).toBe(1.75);
    expect(scaleFactor(4, 2)).toBe(0.5);
    expect(scaleFactor(0, 4)).toBe(1);
    expect(scaleFactor(4, -1)).toBe(1);
  });
});

describe('scaleQuantity by rule', () => {
  it.each([
    ['linear', 10, 2, 20],
    ['fixed', 10, 2, 10],
    ['to_taste', 10, 2, 10],
    ['sublinear', 10, 1, 10],
  ] as const)('%s: %p x %p = %p', (rule, quantity, factor, expected) => {
    expect(scaleQuantity(quantity, rule, factor)).toBe(expected);
  });

  it('grows sublinear amounts slower than portions, and shrinks them slower too', () => {
    expect(scaleQuantity(10, 'sublinear', 2)).toBeGreaterThan(10);
    expect(scaleQuantity(10, 'sublinear', 2)).toBeLessThan(20);
    expect(scaleQuantity(10, 'sublinear', 0.5)).toBeGreaterThan(5);
  });
});

describe('scaleIngredient', () => {
  it('shows amounts exactly as written when nothing is scaled', () => {
    expect(scaled(123, 'g', 1)).toEqual({ quantity: 123, unit: 'g', approximate: false });
    expect(scaled(1.75, 'pc', 1).quantity).toBe(1.75);
  });

  it.each([
    // 4 -> 7 servings (factor 1.75), the plan's acceptance example
    [3, 'pc', 1.75, 5, 'pc'], // 5.25 eggs -> 5
    [2, 'pc', 1.75, 4, 'pc'], // 3.5 eggs -> 4, never 3.5 eggs
    [1, 'pc', 1.75, 2, 'pc'], // 1.75 eggs -> 2
    [400, 'g', 1.75, 700, 'g'],
    [150, 'g', 1.75, 265, 'g'], // 262.5 -> 265
    [60, 'g', 1.75, 105, 'g'],
    [500, 'ml', 1.75, 875, 'ml'],
    [1, 'tbsp', 1.75, 1.75, 'tbsp'],
    [1, 'tsp', 1.75, 1.75, 'tsp'],
    [1, 'clove', 1.75, 2, 'clove'],
    [1, 'pinch', 1.75, 2, 'pinch'],
    // larger and smaller batches
    [600, 'g', 2, 1.2, 'kg'],
    [750, 'ml', 2, 1.5, 'l'],
    [1, 'kg', 0.5, 500, 'g'],
    [3, 'g', 0.5, 1.5, 'g'],
    [1, 'g', 0.25, 0.5, 'g'], // never rounded away to zero
    [2, 'pc', 0.25, 1, 'pc'], // at least one piece
    [0.5, 'pc', 2, 1, 'pc'], // half a lemon doubled
    [0.5, 'pc', 3, 1.5, 'pc'], // halves stay allowed when the recipe used them
    [1, 'tsp', 0.1, 0.25, 'tsp'],
    [8, 'dl', 1.5, 1.2, 'l'],
  ])('%p %s x %p -> %p %s', (quantity, unit, factor, expectedQuantity, expectedUnit) => {
    const result = scaled(quantity, unit, factor);
    expect(result.quantity).toBeCloseTo(expectedQuantity, 6);
    expect(result.unit).toBe(expectedUnit);
  });

  it('keeps fixed amounts and has no amount for "to taste"', () => {
    expect(scaled(1, 'leaf', 3, 'fixed')).toMatchObject({ quantity: 1, unit: 'leaf' });
    expect(scaled(null, 'to_taste', 2)).toEqual({
      quantity: null,
      unit: 'to_taste',
      approximate: false,
    });
    expect(scaled(5, 'to_taste', 2).quantity).toBeNull();
    expect(scaled(null, 'g', 2).quantity).toBeNull();
  });

  it('treats a number without unit like pieces', () => {
    expect(scaled(3, null, 1.75)).toMatchObject({ quantity: 5, unit: null });
  });

  it('marks big rounding steps as approximate', () => {
    expect(scaled(1, 'pc', 1.4).approximate).toBe(true); // 1.4 -> 1
    expect(scaled(400, 'g', 1.75).approximate).toBe(false);
  });

  it('converts to imperial for display', () => {
    expect(scaleIngredient(ing(500, 'g'), 1, 'imperial')).toMatchObject({
      quantity: 1,
      unit: 'lb',
    });
    expect(scaleIngredient(ing(100, 'g'), 1, 'imperial')).toMatchObject({
      quantity: 3.5,
      unit: 'oz',
    });
    // From one cup up, imperial volumes show as cups.
    expect(scaleIngredient(ing(250, 'ml'), 1, 'imperial')).toMatchObject({
      quantity: 1,
      unit: 'cup',
    });
    expect(scaleIngredient(ing(2, 'tbsp'), 2, 'imperial')).toMatchObject({
      quantity: 4,
      unit: 'tbsp',
    });
  });
});

describe('scaleRecipe', () => {
  const carbonara = [
    { name: 'spaghetti', ...ing(400, 'g') },
    { name: 'guanciale', ...ing(150, 'g') },
    { name: 'egg yolks', ...ing(4, 'pc') },
    { name: 'pecorino', ...ing(60, 'g') },
    { name: 'pepper', ...ing(null, 'to_taste') },
    { name: 'salt for the water', ...ing(1, 'tbsp', 'sublinear') },
  ];

  it('gives sensible amounts from 4 to 7 servings', () => {
    const result = scaleRecipe(carbonara, 4, 7).map((row) => [
      row.name,
      row.scaled.quantity,
      row.scaled.unit,
    ]);
    expect(result).toEqual([
      ['spaghetti', 700, 'g'],
      ['guanciale', 265, 'g'],
      ['egg yolks', 7, 'pc'],
      ['pecorino', 105, 'g'],
      ['pepper', null, 'to_taste'],
      ['salt for the water', 1.5, 'tbsp'],
    ]);
  });

  it('keeps every other field of the ingredient', () => {
    expect(scaleRecipe(carbonara, 4, 4)[0]).toMatchObject({ name: 'spaghetti', quantity: 400 });
  });

  it('never produces a fractional egg for any serving count', () => {
    for (let servings = 1; servings <= 12; servings += 1) {
      for (const row of scaleRecipe(carbonara, 4, servings)) {
        if (row.unit === 'pc') expect(Number.isInteger(row.scaled.quantity)).toBe(true);
      }
    }
  });
});

describe('display in the chosen unit system', () => {
  const flour = { densityGPerMl: 0.53, isLiquid: false };
  const oil = { densityGPerMl: 0.92, isLiquid: true };
  const show = (
    quantity: number,
    unit: string,
    system: 'metric' | 'imperial',
    extra: object = {},
    factor = 1,
  ) => scaleIngredient({ ...ing(quantity, unit), ...extra }, factor, system);

  it('shows imperial recipes in metric when metric is set', () => {
    expect(show(8, 'oz', 'metric')).toMatchObject({ quantity: 225, unit: 'g' });
    expect(show(2, 'lb', 'metric')).toMatchObject({ quantity: 905, unit: 'g' });
    expect(show(3, 'lb', 'metric')).toMatchObject({ quantity: 1.35, unit: 'kg' });
    expect(show(4, 'fl_oz', 'metric')).toMatchObject({ quantity: 120, unit: 'ml' });
  });

  it('turns cups into grams for solids and millilitres for liquids', () => {
    expect(show(1, 'cup', 'metric', flour)).toMatchObject({ quantity: 125, unit: 'g' });
    expect(show(1, 'cup', 'metric', oil)).toMatchObject({ quantity: 235, unit: 'ml' });
    expect(show(1, 'cup', 'metric')).toMatchObject({ quantity: 235, unit: 'ml' });
    expect(show(1.5, 'cup', 'imperial', flour)).toMatchObject({ quantity: 1.5, unit: 'cup' });
  });

  it('shows metric recipes in imperial when imperial is set', () => {
    expect(show(500, 'g', 'imperial')).toMatchObject({ quantity: 1, unit: 'lb' });
    const flOz = show(100, 'ml', 'imperial');
    expect(flOz.unit).toBe('fl_oz');
    expect(flOz.quantity).toBeCloseTo(10 / 3);
  });

  it('keeps metric amounts exactly as written in metric', () => {
    expect(show(123, 'g', 'metric')).toEqual({ quantity: 123, unit: 'g', approximate: false });
  });

  it('keeps spoons and adds the amount in brackets', () => {
    expect(show(1, 'tbsp', 'metric', oil)).toMatchObject({
      quantity: 1,
      unit: 'tbsp',
      equivalent: { quantity: 15, unit: 'ml' },
    });
    expect(show(1, 'tbsp', 'metric', flour)).toMatchObject({
      unit: 'tbsp',
      equivalent: { quantity: 8, unit: 'g' },
    });
    expect(show(2, 'tsp', 'metric', { densityGPerMl: 1.2, isLiquid: false })).toMatchObject({
      equivalent: { quantity: 12, unit: 'g' },
    });
    expect(show(1, 'tbsp', 'imperial', oil)).toMatchObject({
      unit: 'tbsp',
      equivalent: { quantity: 0.5, unit: 'fl_oz' },
    });
    expect(show(1, 'tbsp', 'imperial', { densityGPerMl: 0.85, isLiquid: false })).toMatchObject({
      equivalent: { quantity: 0.5, unit: 'oz' },
    });
  });

  it('shows ml for spoons of unlinked ingredients', () => {
    expect(show(1, 'tbsp', 'metric')).toMatchObject({ equivalent: { quantity: 15, unit: 'ml' } });
  });

  it('scales spoons to friendly fractions', () => {
    expect(show(1, 'tbsp', 'metric', oil, 1.5)).toMatchObject({ quantity: 1.5, unit: 'tbsp' });
    expect(show(1, 'tsp', 'metric', oil, 1 / 3)).toMatchObject({ quantity: 1 / 3, unit: 'tsp' });
  });
});
