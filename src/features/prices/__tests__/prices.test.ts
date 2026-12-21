/** @jest-environment node */
import { mergeNeeds, type NeedLine } from '@/features/pantry/stock';

import {
  baseUnitOf,
  displayUnitPrice,
  estimateCost,
  formatMoney,
  priceStats,
  unitPriceOf,
  type PriceRecord,
} from '../prices';

const record = (extra: Partial<PriceRecord> & { id: string }): PriceRecord => ({
  ingredientId: 'pasta',
  priceCents: 129,
  packQuantity: 500,
  packUnit: 'g',
  storeId: null,
  recordedAt: 1,
  ...extra,
});
const facts = (id: string) =>
  id === 'egg' ? { avgUnitWeightG: 60 } : id === 'flour' ? { densityGPerMl: 0.55 } : {};
const line = (extra: Partial<NeedLine>): NeedLine => ({
  ingredientId: 'pasta',
  name: 'Pasta',
  quantity: 250,
  unit: 'g',
  ...extra,
});

describe('unit price', () => {
  it('1.29 EUR for 500 g is 2.58 EUR per kg (the Phase 8 acceptance case)', () => {
    const price = unitPriceOf(record({ id: 'a' }))!;
    expect(displayUnitPrice(price)).toEqual({ value: expect.closeTo(2.58, 5), per: 'kg' });
  });
  it('reads litres, millilitres, pieces and other packs', () => {
    expect(
      displayUnitPrice(
        unitPriceOf(record({ id: 'a', priceCents: 99, packQuantity: 1, packUnit: 'l' }))!,
      ),
    ).toEqual({ value: expect.closeTo(0.99), per: 'l' });
    expect(
      displayUnitPrice(
        unitPriceOf(record({ id: 'a', priceCents: 300, packQuantity: 10, packUnit: 'pc' }))!,
      ),
    ).toEqual({ value: expect.closeTo(0.3), per: 'pc' });
    expect(baseUnitOf('kg')).toBe('g');
    expect(baseUnitOf('tbsp')).toBe('ml');
    expect(baseUnitOf('pinch')).toBeNull();
  });
  it('refuses an unusable pack', () => {
    expect(unitPriceOf(record({ id: 'a', packQuantity: 0 }))).toBeNull();
    expect(unitPriceOf(record({ id: 'a', packUnit: 'pinch' }))).toBeNull();
  });
});

describe('price statistics', () => {
  const history = [
    record({ id: '1', priceCents: 129, recordedAt: 1 }),
    record({ id: '2', priceCents: 99, recordedAt: 2 }),
    record({ id: '3', priceCents: 149, recordedAt: 3 }),
  ];
  it('gives last, average, lowest and trend', () => {
    const stats = priceStats(history)!;
    expect(stats.count).toBe(3);
    expect(displayUnitPrice(stats.last).value).toBeCloseTo(2.98);
    expect(displayUnitPrice(stats.lowest).value).toBeCloseTo(1.98);
    expect(displayUnitPrice(stats.average).value).toBeCloseTo(2.5133, 3);
    expect(stats.trend).toBeCloseTo((149 - 129) / 129);
  });
  it('ignores prices in another dimension and has none for an empty history', () => {
    const mixed = [...history, record({ id: '0', recordedAt: 0, packUnit: 'pc', packQuantity: 1 })];
    expect(priceStats(mixed)?.count).toBe(3);
    expect(priceStats([])).toBeNull();
    expect(priceStats([record({ id: 'x' })])?.trend).toBeNull();
  });
});

describe('cost estimate', () => {
  const stats = (id: string) =>
    priceStats(
      id === 'pasta'
        ? [record({ id: '1' })]
        : id === 'egg'
          ? [
              record({
                id: '2',
                ingredientId: 'egg',
                priceCents: 300,
                packQuantity: 10,
                packUnit: 'pc',
              }),
            ]
          : id === 'flour'
            ? [
                record({
                  id: '3',
                  ingredientId: 'flour',
                  priceCents: 100,
                  packQuantity: 1,
                  packUnit: 'kg',
                }),
              ]
            : [],
    );

  it('is the share of the pack the recipe uses, per portion', () => {
    const needs = mergeNeeds([line({ quantity: 250 })]);
    const estimate = estimateCost(needs, stats, facts, 2);
    expect(estimate.total).toBeCloseTo(0.645);
    expect(estimate.perPortion).toBeCloseTo(0.3225);
    expect(estimate.complete).toBe(true);
  });

  it('prices pieces by weight and weight by pieces', () => {
    const estimate = estimateCost(
      mergeNeeds([
        line({ ingredientId: 'egg', name: 'Egg', quantity: 120, unit: 'g' }),
        line({ ingredientId: 'flour', name: 'Flour', quantity: 2, unit: 'cup' }),
      ]),
      stats,
      facts,
      4,
    );
    expect(estimate.lines[0]?.cost).toBeCloseTo(0.6);
    expect(estimate.lines[1]?.cost).toBeGreaterThan(0);
  });

  it('says which lines have no price or cannot be compared, and skips optional and to-taste lines', () => {
    const estimate = estimateCost(
      mergeNeeds([
        line({ ingredientId: 'salt', name: 'Salt', quantity: 5, unit: 'g' }),
        line({ ingredientId: null, name: 'Lemon zest', quantity: 1, unit: 'tsp' }),
        line({ ingredientId: 'egg', name: 'Egg', quantity: 1, unit: 'cup' }),
        line({ ingredientId: 'pasta', name: 'Pasta', quantity: null, unit: null }),
        line({ ingredientId: 'pasta', name: 'Pasta', quantity: 100, unit: 'g', optional: true }),
      ]),
      stats,
      facts,
      2,
    );
    expect(estimate.missing.map((m) => [m.need.name, m.reason])).toEqual([
      ['Salt', 'noPrice'],
      ['Lemon zest', 'noPrice'],
      ['Egg', 'unitMismatch'],
    ]);
    expect(estimate.complete).toBe(false);
    expect(estimate.total).toBe(0);
  });

  it('can use the average or the lowest price', () => {
    const many = (id: string) =>
      id === 'pasta'
        ? priceStats([
            record({ id: '1', priceCents: 100, recordedAt: 1 }),
            record({ id: '2', priceCents: 200, recordedAt: 2 }),
          ])
        : null;
    const needs = mergeNeeds([line({ quantity: 500 })]);
    expect(estimateCost(needs, many, facts, 1, 'latest').total).toBeCloseTo(2);
    expect(estimateCost(needs, many, facts, 1, 'lowest').total).toBeCloseTo(1);
    expect(estimateCost(needs, many, facts, 1, 'average').total).toBeCloseTo(1.5);
  });
});

describe('money', () => {
  it('writes two decimals in the language of the reader', () => {
    expect(formatMoney(2.5, 'en')).toBe('€2.50');
    expect(formatMoney(2.585, 'de')).toBe('2,59\u00a0€');
    expect(formatMoney(0.3, 'it')).toBe('0,30\u00a0€');
  });
});
