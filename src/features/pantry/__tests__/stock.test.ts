/** @jest-environment node */
import {
  checkNeeds,
  cookability,
  isoDateIn,
  convertAmount,
  daysUntil,
  mergeNeeds,
  planDeduction,
  toBuy,
  type NeedLine,
  type StockItem,
} from '../stock';

const facts = (id: string) =>
  id === 'flour'
    ? { densityGPerMl: 0.55 }
    : id === 'egg'
      ? { avgUnitWeightG: 60 }
      : id === 'milk'
        ? { densityGPerMl: 1.03 }
        : {};
const line = (extra: Partial<NeedLine>): NeedLine => ({
  ingredientId: 'flour',
  name: 'Flour',
  quantity: 500,
  unit: 'g',
  ...extra,
});
const stock = (extra: Partial<StockItem> & { id: string }): StockItem => ({
  ingredientId: 'flour',
  name: 'Flour',
  quantity: 300,
  unit: 'g',
  expiresOn: null,
  ...extra,
});

describe('converting amounts', () => {
  it('converts across mass, volume and pieces when facts are known', () => {
    expect(convertAmount(0.3, 'kg', 'g')).toBeCloseTo(300);
    expect(convertAmount(200, 'ml', 'g', { densityGPerMl: 1.03 })).toBeCloseTo(206);
    expect(convertAmount(3, 'pc', 'g', { avgUnitWeightG: 60 })).toBe(180);
    expect(convertAmount(120, 'g', 'pc', { avgUnitWeightG: 60 })).toBe(2);
    expect(convertAmount(3, 'pc', 'g')).toBeNull();
    expect(convertAmount(3, 'clove', 'g')).toBeNull();
    expect(convertAmount(1, null, 'g')).toBeNull();
  });
});

describe('merging needs', () => {
  it('adds the same food across recipes, also in another unit', () => {
    const merged = mergeNeeds(
      [
        line({ quantity: 200, sources: ['a'] }),
        line({ quantity: 0.3, unit: 'kg', sources: ['b'] }),
        line({ ingredientId: 'egg', name: 'Egg', quantity: 2, unit: 'pc' }),
      ],
      facts,
    );
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ quantity: 500, unit: 'g', sources: ['a', 'b'] });
  });

  it('keeps amounts that cannot be added as separate lines, and matches text lines by name', () => {
    const merged = mergeNeeds([
      line({ ingredientId: null, name: 'Saffron', quantity: 1, unit: 'pinch' }),
      line({ ingredientId: null, name: 'saffron', quantity: 2, unit: 'pinch' }),
      line({ ingredientId: 'salt', name: 'Salt', quantity: 1, unit: 'tsp' }),
      line({ ingredientId: 'salt', name: 'Salt', quantity: null, unit: null }),
    ]);
    expect(merged.map((n) => [n.name, n.quantity])).toEqual([
      ['Saffron', 3],
      ['Salt', 1],
      ['Salt', null],
    ]);
  });

  it('is optional only when every line is', () => {
    const merged = mergeNeeds([line({ optional: true }), line({ optional: false })]);
    expect(merged[0]?.optional).toBe(false);
  });
});

describe('checking against the stock', () => {
  it('500 g needed, 0.3 kg at home: buy 200 g (the Phase 6 acceptance case)', () => {
    const checks = checkNeeds(
      mergeNeeds([line({ quantity: 500 })], facts),
      [stock({ id: 's1', quantity: 0.3, unit: 'kg' })],
      facts,
    );
    expect(checks[0]).toMatchObject({ status: 'partial', missing: 200 });
    expect(toBuy(checks)).toEqual([
      expect.objectContaining({ ingredientId: 'flour', quantity: 200, unit: 'g' }),
    ]);
  });

  it('knows have, missing, check, unmatched and a stocked item without amount', () => {
    const needs = mergeNeeds(
      [
        line({ quantity: 100 }),
        line({ ingredientId: 'butter', name: 'Butter', quantity: 50 }),
        line({ ingredientId: 'milk', name: 'Milk', quantity: 2, unit: 'cup' }),
        line({ ingredientId: null, name: 'Lemon zest', quantity: 1, unit: 'tsp' }),
        line({ ingredientId: 'oil', name: 'Oil', quantity: 100, unit: 'ml' }),
      ],
      facts,
    );
    const checks = checkNeeds(
      needs,
      [
        stock({ id: 'a', quantity: 300 }),
        stock({ id: 'b', ingredientId: 'milk', name: 'Milk', quantity: 3, unit: 'pc' }),
        stock({ id: 'c', ingredientId: 'oil', name: 'Oil', quantity: null, unit: null }),
      ],
      facts,
    );
    expect(checks.map((c) => c.status)).toEqual(['have', 'missing', 'check', 'unmatched', 'have']);
  });

  it('shares one stock between two needs of the same food', () => {
    const needs = mergeNeeds(
      [line({ quantity: 200 }), line({ quantity: 2, unit: 'tsp' })],
      () => ({}),
    );
    // 200 g and 2 tsp do not convert without density: two needs, one stock of 250 g.
    const checks = checkNeeds(needs, [stock({ id: 'a', quantity: 250 })]);
    expect(checks[0]?.status).toBe('have');
    expect(checks[1]?.status).toBe('check');
  });

  it('leaves optional lines out of the shopping list', () => {
    const checks = checkNeeds(mergeNeeds([line({ optional: true })]), []);
    expect(checks[0]?.status).toBe('missing');
    expect(toBuy(checks)).toEqual([]);
  });

  it('counts pieces against weight with the piece weight', () => {
    const checks = checkNeeds(
      mergeNeeds([line({ ingredientId: 'egg', name: 'Egg', quantity: 4, unit: 'pc' })], facts),
      [stock({ id: 'e', ingredientId: 'egg', name: 'Egg', quantity: 120, unit: 'g' })],
      facts,
    );
    expect(checks[0]).toMatchObject({ status: 'partial', missing: 2 });
  });
});

describe('alternatives', () => {
  it('says which allowed alternative is at home when something is missing', () => {
    const needs = mergeNeeds([
      line({
        ingredientId: 'butter',
        name: 'Butter',
        quantity: 100,
        alternatives: [
          { ingredientId: 'margarine', name: 'Margarine' },
          { ingredientId: 'olive_oil', name: 'Olive oil' },
        ],
      }),
    ]);
    const checks = checkNeeds(needs, [
      stock({ id: 'o', ingredientId: 'olive_oil', name: 'Olive oil', quantity: 1, unit: 'l' }),
    ]);
    expect(checks[0]).toMatchObject({ status: 'missing', instead: { name: 'Olive oil' } });
    // Nothing at home for the alternatives: no hint, and a covered need gets none.
    expect(checkNeeds(needs, [])[0]?.instead).toBeUndefined();
    const covered = checkNeeds(needs, [stock({ id: 'b', ingredientId: 'butter', quantity: 200 })]);
    expect(covered[0]?.instead).toBeUndefined();
  });
});

describe('cooking takes from the stock', () => {
  it('uses the item that expires first, then the next', () => {
    const needs = mergeNeeds([line({ quantity: 400 })], facts);
    const changes = planDeduction(
      needs,
      [
        stock({ id: 'late', quantity: 500, expiresOn: '2027-03-01' }),
        stock({ id: 'soon', quantity: 300, expiresOn: '2027-01-01' }),
      ],
      facts,
    );
    expect(changes).toEqual([
      { id: 'soon', before: 300, after: 0 },
      { id: 'late', before: 500, after: 400 },
    ]);
  });

  it('subtracts in the unit of the stock item', () => {
    const changes = planDeduction(
      mergeNeeds([line({ quantity: 250 })], facts),
      [stock({ id: 'k', quantity: 1, unit: 'kg' })],
      facts,
    );
    expect(changes).toEqual([{ id: 'k', before: 1, after: 0.75 }]);
  });

  it('never goes below zero, and skips optional, to-taste and unmeasured items', () => {
    const changes = planDeduction(
      mergeNeeds(
        [
          line({ quantity: 900 }),
          line({ ingredientId: 'salt', name: 'Salt', quantity: null, unit: null }),
          line({ ingredientId: 'oil', name: 'Oil', quantity: 10, unit: 'ml', optional: true }),
        ],
        facts,
      ),
      [
        stock({ id: 'a', quantity: 300 }),
        stock({ id: 'b', ingredientId: 'salt', name: 'Salt', quantity: 1000 }),
        stock({ id: 'c', ingredientId: 'oil', name: 'Oil', quantity: null, unit: null }),
      ],
      facts,
    );
    expect(changes).toEqual([{ id: 'a', before: 300, after: 0 }]);
  });
});

describe('expiry', () => {
  const today = new Date(2027, 0, 10);
  it('counts days, negative when past', () => {
    expect(daysUntil('2027-01-10', today)).toBe(0);
    expect(daysUntil('2027-01-13', today)).toBe(3);
    expect(daysUntil('2027-01-08', today)).toBe(-2);
    expect(daysUntil(null, today)).toBeNull();
    expect(daysUntil('soon', today)).toBeNull();
  });
});

describe('general foods and their kinds', () => {
  const onion = (extra: Partial<NeedLine>) =>
    line({ ingredientId: 'onion', name: 'Onion', unit: 'pc', quantity: 2, ...extra });
  const red = stock({
    id: 'r',
    ingredientId: 'red_onion',
    name: 'Red onion',
    unit: 'pc',
    quantity: 3,
  });

  it('a red onion at home is an onion, and is used once', () => {
    const checks = checkNeeds(
      mergeNeeds([onion({}), onion({ ingredientId: 'red_onion', name: 'Red onion' })]),
      [red],
    );
    expect(checks[0]).toMatchObject({ status: 'have' });
    expect(checks[1]).toMatchObject({ status: 'partial', have: 1, missing: 1 });
  });

  it('a plain onion is only offered instead of a red one', () => {
    const plain = stock({ id: 'o', ingredientId: 'onion', name: 'Onion', unit: 'pc', quantity: 3 });
    const [check] = checkNeeds(mergeNeeds([onion({ ingredientId: 'red_onion' })]), [plain]);
    expect(check).toMatchObject({ status: 'missing', instead: { ingredientId: 'onion' } });
  });

  it('cooking uses the food itself before one of its kinds', () => {
    const plain = stock({ id: 'o', ingredientId: 'onion', unit: 'pc', quantity: 1 });
    expect(planDeduction(mergeNeeds([onion({})]), [red, plain])).toEqual([
      { id: 'o', before: 1, after: 0 },
      { id: 'r', before: 3, after: 2 },
    ]);
  });
});

describe('cookability', () => {
  it('counts the lines that are not at home, leaving optional lines out', () => {
    const lines = [
      line({ quantity: 200 }),
      line({ ingredientId: 'butter', name: 'Butter', quantity: 50 }),
      line({ ingredientId: null, name: 'Mystery', quantity: 1, unit: 'pc' }),
      line({ ingredientId: 'oil', name: 'Oil', quantity: 1, unit: 'tbsp', optional: true }),
    ];
    expect(cookability(lines, [stock({ id: 'a', quantity: 500 })])).toEqual({
      total: 3,
      missing: 2,
    });
    expect(cookability([], [])).toEqual({ total: 0, missing: 0 });
  });
});

describe('isoDateIn', () => {
  it('adds days across month and year ends', () => {
    expect(isoDateIn(0, new Date(2026, 11, 21))).toBe('2026-12-21');
    expect(isoDateIn(7, new Date(2026, 11, 28))).toBe('2027-01-04');
    expect(isoDateIn(30, new Date(2027, 0, 31))).toBe('2027-03-02');
  });
});
