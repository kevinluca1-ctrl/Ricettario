import { convert, dimensionOf, displayUnit, toBase, toGrams } from '../units';

describe('units', () => {
  it.each([
    ['g', 'mass'],
    ['kg', 'mass'],
    ['ml', 'volume'],
    ['tbsp', 'volume'],
    ['cup', 'volume'],
    ['pc', 'count'],
    ['clove', 'count'],
    ['pinch', 'approximate'],
    ['to_taste', 'none'],
    [null, 'none'],
  ] as const)('%p is %p', (unit, dimension) => {
    expect(dimensionOf(unit)).toBe(dimension);
  });

  it.each([
    [1, 'kg', 'g', 1000],
    [250, 'g', 'kg', 0.25],
    [1, 'l', 'ml', 1000],
    [2, 'dl', 'ml', 200],
    [3, 'cl', 'ml', 30],
    [1, 'tbsp', 'tsp', 3],
    [1, 'cup', 'ml', 250],
    [100, 'g', 'oz', 3.527396195],
    [1, 'lb', 'g', 453.59237],
    [1, 'us_cup', 'ml', 236.5882365],
  ])('%p %s = %p %s', (quantity, from, to, expected) => {
    expect(convert(quantity, from, to)).toBeCloseTo(expected, 6);
  });

  it('converts between volume and mass only with a density', () => {
    expect(convert(100, 'ml', 'g')).toBeNull();
    expect(convert(100, 'ml', 'g', 0.92)).toBeCloseTo(92);
    expect(convert(1, 'cup', 'g', 0.53)).toBeCloseTo(132.5);
    expect(convert(46, 'g', 'ml', 0.92)).toBeCloseTo(50);
    expect(convert(1, 'pc', 'g', 1)).toBeNull();
    expect(convert(1, 'pinch', 'g')).toBeNull();
  });

  it('measures grams with density and piece weight', () => {
    expect(toGrams(2, 'tbsp', { densityGPerMl: 0.92 })).toBeCloseTo(27.6);
    expect(toGrams(3, 'pc', { avgUnitWeightG: 55 })).toBe(165);
    expect(toGrams(3, null, { avgUnitWeightG: 55 })).toBe(165);
    expect(toGrams(1, 'clove', {})).toBeNull();
    expect(toGrams(1.5, 'kg')).toBe(1500);
    expect(toBase(1, 'pc')).toBeNull();
  });

  it('maps metric units to imperial ones for display', () => {
    expect(displayUnit('g', 'imperial')).toBe('oz');
    expect(displayUnit('l', 'imperial')).toBe('fl_oz');
    expect(displayUnit('cup', 'imperial')).toBe('us_cup');
    expect(displayUnit('tbsp', 'imperial')).toBe('tbsp');
    expect(displayUnit('g', 'metric')).toBe('g');
  });
});
