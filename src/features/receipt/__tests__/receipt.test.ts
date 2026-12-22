/** @jest-environment node */
import type { Receipt } from '@/features/import/ai/receipt';
import { fold } from '@/features/search/text';

import {
  amountOf,
  buildRows,
  checkTotal,
  matchStore,
  needsHouseholdQuestion,
  packPriceCents,
} from '../receipt';

const line = (
  extra: Partial<Receipt['lines'][number]> & { name: string },
): Receipt['lines'][number] => ({
  text: extra.name.toUpperCase(),
  count: 1,
  packQuantity: null,
  unit: null,
  lineTotal: null,
  kind: 'food',
  ...extra,
});
const receipt: Receipt = {
  store: 'REWE Markt GmbH',
  date: '2026-12-20',
  currency: 'EUR',
  total: 13.01,
  lines: [
    line({ name: 'Spaghetti', packQuantity: 500, unit: 'g', lineTotal: 1.29 }),
    line({ name: 'Eier', count: 2, lineTotal: 3.58 }),
    line({ name: 'Toilettenpapier', kind: 'household', lineTotal: 2.99 }),
    line({ name: 'Bohrmaschine', kind: 'durable', lineTotal: 4.99 }),
    line({ name: 'Pfand', kind: 'other', lineTotal: 0.25 }),
    line({ name: 'Rabatt', kind: 'other', lineTotal: -0.09 }),
  ],
};
const guess = (name: string) => (name === 'Spaghetti' ? 'spaghetti' : null);

describe('receipt rows', () => {
  it('brings food in, leaves lasting goods, deposits and discounts out', () => {
    const rows = buildRows(receipt, guess, 'off');
    expect(rows.map((r) => [r.name, r.kind, r.include])).toEqual([
      ['Spaghetti', 'food', true],
      ['Eier', 'food', true],
      ['Toilettenpapier', 'household', false],
      ['Bohrmaschine', 'ignore', false],
      ['Pfand', 'ignore', false],
      ['Rabatt', 'ignore', false],
    ]);
    expect(rows[0]).toMatchObject({ ingredientId: 'spaghetti', lineCents: 129 });
  });

  it('brings household items in only when they are tracked', () => {
    expect(buildRows(receipt, guess, 'on')[2]).toMatchObject({ kind: 'household', include: true });
    expect(buildRows(receipt, guess, 'ask')[2]?.include).toBe(false);
  });

  it('asks about household items only while the setting is undecided', () => {
    const rows = buildRows(receipt, guess, 'ask');
    expect(needsHouseholdQuestion(rows, 'ask')).toBe(true);
    expect(needsHouseholdQuestion(rows, 'on')).toBe(false);
    expect(needsHouseholdQuestion(rows, 'off')).toBe(false);
    expect(
      needsHouseholdQuestion(
        buildRows({ ...receipt, lines: [receipt.lines[0]!] }, guess, 'ask'),
        'ask',
      ),
    ).toBe(false);
  });

  it('works out what arrives and what one pack cost', () => {
    const [pasta, eggs] = buildRows(receipt, guess, 'on');
    expect(amountOf(pasta!)).toEqual({ quantity: 500, unit: 'g' });
    expect(amountOf(eggs!)).toEqual({ quantity: 2, unit: 'pc' });
    expect(amountOf({ count: 3, packQuantity: 0.5, unit: 'l' })).toEqual({
      quantity: 1.5,
      unit: 'l',
    });
    expect(packPriceCents(pasta!)).toBe(129);
    expect(packPriceCents(eggs!)).toBe(179);
    expect(packPriceCents({ count: 1, lineCents: null })).toBeNull();
  });
});

describe('total check', () => {
  it('says when the lines add up to the printed total', () => {
    expect(checkTotal(buildRows(receipt, guess, 'on'), receipt.total)).toEqual({
      sumCents: 1301,
      totalCents: 1301,
      unreadable: 0,
      matches: true,
    });
  });
  it('flags a difference and unreadable prices, and has nothing without a total', () => {
    expect(checkTotal(buildRows(receipt, guess, 'on'), 20)?.matches).toBe(false);
    const unreadable = {
      ...receipt,
      lines: [...receipt.lines, line({ name: 'Brot', lineTotal: null })],
    };
    expect(checkTotal(buildRows(unreadable, guess, 'on'), unreadable.total)).toMatchObject({
      unreadable: 1,
      matches: false,
    });
    expect(checkTotal(buildRows(receipt, guess, 'on'), null)).toBeNull();
  });
});

describe('store on the receipt', () => {
  const stores = [
    { id: 'rewe', name: 'REWE' },
    { id: 'dm', name: 'dm' },
    { id: 'coop', name: 'Coop' },
  ];
  it('finds the chain in the printed name', () => {
    expect(matchStore('REWE Markt GmbH', stores, fold)?.id).toBe('rewe');
    expect(matchStore('dm-drogerie markt', stores, fold)?.id).toBe('dm');
    expect(matchStore('Wochenmarkt Heidelberg', stores, fold)).toBeNull();
    expect(matchStore('Admiral', stores, fold)).toBeNull();
    expect(matchStore(null, stores, fold)).toBeNull();
  });
});
