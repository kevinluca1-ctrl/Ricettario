import {
  formatAmount,
  formatNumber,
  ingredientLineParts,
  numberToInput,
  parseOptionalNumber,
  parseQuantity,
  quantityChars,
  quantityToInput,
  splitMinutes,
  tidyQuantity,
  withFraction,
} from '../format';

describe('parseQuantity', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['200', 200],
    ['1,5', 1.5],
    ['1.5', 1.5],
    [',5', 0.5],
    ['1/2', 0.5],
    ['3 / 4', 0.75],
    ['1 1/2', 1.5],
    ['½', 0.5],
    ['1½', 1.5],
    ['2 ¼', 2.25],
  ])('%j -> %p', (text, expected) => {
    expect(parseQuantity(text)).toEqual({ ok: true, value: expected });
  });

  it.each(['abc', '1/0', '1 1/0', '1,2,3', '1..5', '2 eggs', '1 000'])('rejects %j', (text) => {
    expect(parseQuantity(text)).toEqual({ ok: false });
  });
});

describe('typing an amount', () => {
  it.each([
    ['1/2', '½'],
    ['0.5', '½'],
    ['0,5', '½'],
    ['½', '½'],
    ['1/4', '¼'],
    ['0,25', '¼'],
    ['3/4', '¾'],
    ['0.75', '¾'],
    ['1 1/2', '1½'],
    ['2,5', '2½'],
    ['200', '200'],
    ['1,3', '1,3'],
    ['', ''],
    ['1/', '1/'],
  ])('%j is written as %j', (typed, shown) => {
    expect(tidyQuantity(typed, null, 'de')).toBe(shown);
  });

  it('means the same number however it was written', () => {
    for (const text of ['1/2', '0.5', '0,5', '½']) {
      expect(parseQuantity(text)).toEqual({ ok: true, value: 0.5 });
    }
  });

  it('takes no letters', () => {
    expect(quantityChars('2 eggs')).toBe('2 ');
    expect(quantityChars('1½')).toBe('1½');
    expect(quantityChars('1⁄2')).toBe('1/2');
    expect(quantityChars('abc')).toBe('');
  });

  it.each([
    ['', '½', '½'],
    ['1', '½', '1½'],
    ['1¼', '½', '1½'],
    ['0,5', '¼', '¼'],
    // A second tap takes it away again.
    ['1½', '½', '1'],
    ['½', '½', ''],
  ])('%j and a tap on %s gives %j', (typed, tapped, text) => {
    expect(withFraction(typed, tapped)).toBe(text);
  });
});

describe('parseOptionalNumber', () => {
  it('accepts decimals with comma or point and negatives', () => {
    expect(parseOptionalNumber('180')).toEqual({ ok: true, value: 180 });
    expect(parseOptionalNumber('2,5')).toEqual({ ok: true, value: 2.5 });
    expect(parseOptionalNumber('-18')).toEqual({ ok: true, value: -18 });
    expect(parseOptionalNumber('')).toEqual({ ok: true, value: null });
    expect(parseOptionalNumber('1/2')).toEqual({ ok: false });
  });
});

describe('formatNumber', () => {
  it('uses the decimal separator of the language and at most 2 decimals', () => {
    expect(formatNumber(1.5, 'de')).toBe('1,5');
    expect(formatNumber(1.5, 'it')).toBe('1,5');
    expect(formatNumber(1.5, 'en')).toBe('1.5');
    expect(formatNumber(1 / 3, 'en')).toBe('0.33');
    expect(formatNumber(1000, 'de')).toBe('1000');
  });

  it('round-trips through the form', () => {
    for (const value of [0.25, 1.5, 200, 1000]) {
      for (const language of ['de', 'en', 'it'] as const) {
        expect(parseQuantity(numberToInput(value, language))).toEqual({ ok: true, value });
      }
    }
    expect(numberToInput(null, 'de')).toBe('');
    for (const value of [0.25, 0.5, 0.75, 1 / 3, 1.5, 1.3, 200]) {
      expect(parseQuantity(quantityToInput(value, null, 'de'))).toEqual({ ok: true, value });
    }
  });
});

describe('splitMinutes', () => {
  it('splits into hours and minutes', () => {
    expect(splitMinutes(45)).toEqual({ hours: 0, minutes: 45 });
    expect(splitMinutes(90)).toEqual({ hours: 1, minutes: 30 });
    expect(splitMinutes(120)).toEqual({ hours: 2, minutes: 0 });
    expect(splitMinutes(-5)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe('ingredientLineParts', () => {
  const options = {
    language: 'en' as const,
    unitLabel: (unit: string, count: number) => (count === 1 ? unit : `${unit}s`),
    optionalLabel: 'optional',
  };
  const base = {
    rawText: 'tomato',
    quantity: null,
    unit: null,
    preparation: null,
    optional: false,
  };

  it('formats amount, unit and notes', () => {
    expect(
      ingredientLineParts({ ...base, quantity: 200, unit: 'g', preparation: 'diced' }, options),
    ).toEqual({ amount: '200 gs', name: 'tomato', notes: ['diced'] });
  });

  it('hides the piece unit', () => {
    expect(ingredientLineParts({ ...base, quantity: 2, unit: 'pc' }, options).amount).toBe('2');
  });

  it('writes one egg and two eggs, with the words behind the comma', () => {
    const eggs = { ...base, rawText: 'uova', quantity: 1, preparation: 'grandi, sbattute' };
    expect(ingredientLineParts(eggs, { ...options, written: 'it' })).toEqual({
      amount: '1',
      name: 'uovo',
      notes: ['grande, sbattuto'],
    });
    expect(ingredientLineParts({ ...base, quantity: 0.5 }, options).name).toBe('tomato');
    expect(ingredientLineParts({ ...base, quantity: 3 }, options).name).toBe('tomatoes');
  });

  it('moves "to taste" to the notes', () => {
    expect(ingredientLineParts({ ...base, unit: 'to_taste' }, options)).toEqual({
      amount: null,
      name: 'tomato',
      notes: ['to_taste'],
    });
  });

  it('lists alternatives after the other notes', () => {
    expect(
      ingredientLineParts(
        {
          ...base,
          rawText: 'basmati rice',
          quantity: 200,
          unit: 'g',
          alternatives: [{ rawText: 'long grain rice' }, { rawText: 'jasmine rice' }],
        },
        { ...options, alternativesLabel: (list) => `or ${list}` },
      ),
    ).toEqual({
      amount: '200 gs',
      name: 'basmati rice',
      notes: ['or long grain rice, jasmine rice'],
    });
  });

  it('shows a unit without an amount and marks optional', () => {
    expect(ingredientLineParts({ ...base, unit: 'bunch', optional: true }, options)).toEqual({
      amount: 'bunch',
      name: 'tomato',
      notes: ['optional'],
    });
  });
});

describe('formatAmount', () => {
  it.each([
    [1.5, 'tbsp', '1½'],
    [0.25, 'cup', '¼'],
    [1 / 3, 'oz', '⅓'],
    [2, 'tsp', '2'],
    // Halves and quarters are always written as such, whatever the unit.
    [0.5, 'kg', '½'],
    [1.5, 'pc', '1½'],
    [0.25, null, '¼'],
    [2.75, null, '2¾'],
    [1 / 3, null, '⅓'],
    [0.33, 'l', '0.33'],
    [1.2, 'kg', '1.2'],
    [0.3, null, '0.3'],
    [2.005, 'g', '2.01'],
  ])('%p %s -> %p', (value, unit, text) => {
    expect(formatAmount(value, unit, 'en')).toBe(text);
  });

  it('shows the equivalent in brackets', () => {
    expect(
      ingredientLineParts(
        {
          rawText: 'olive oil',
          quantity: 1,
          unit: 'tbsp',
          preparation: null,
          optional: false,
          equivalent: { quantity: 15, unit: 'ml' },
        },
        { language: 'en', unitLabel: (unit) => unit, optionalLabel: 'optional' },
      ).amount,
    ).toBe('1 tbsp (15 ml)');
  });
});
