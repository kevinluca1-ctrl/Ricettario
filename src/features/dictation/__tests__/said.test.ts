/** @jest-environment node */
import type { SpokenDate } from '@/features/import/ai/dictateStock';

import {
  amountWasSaid,
  minutesWereSaid,
  nameWasSaid,
  saidNumbers,
  unsaidNumbers,
  wasSaid,
} from '../said';
import { dateFitsQuote, resolveSpokenDate } from '../spokenDate';

describe('was it said?', () => {
  const speech = 'Also ich nehme 500 g Spaghetti und dann äh zwei große Zwiebeln.';
  it('finds the quoted words, with a filler between them, and nothing else', () => {
    expect(wasSaid('500 g Spaghetti', speech)).toBe(true);
    expect(wasSaid('dann zwei große Zwiebeln', speech)).toBe(true);
    expect(wasSaid('zwei Knoblauchzehen', speech)).toBe(false);
    expect(wasSaid('Zwiebeln Spaghetti', speech)).toBe(false);
    expect(wasSaid('', speech)).toBe(false);
    expect(wasSaid(null, speech)).toBe(false);
  });

  it('finds a name with another ending or as the start of a compound', () => {
    expect(nameWasSaid('Zwiebel', speech)).toBe(true);
    expect(nameWasSaid('Weihnachten', 'das gibt es immer als Weihnachtsessen')).toBe(true);
    expect(nameWasSaid('Butter', speech)).toBe(false);
  });

  it.each([
    ['zweihundertfünfzig Gramm', 250],
    ['fünfundzwanzig', 25],
    ['zweieinhalb Liter', 2.5],
    ['anderthalb', 1.5],
    ['ein halbes Pfund', 0.5],
    ['two hundred fifty grams', 250],
    ['duecentocinquanta grammi', 250],
    ['ventuno', 21],
    ['1.000 g', 1000],
    ['1,5 kg', 1.5],
    ['½ Zitrone', 0.5],
    ['3/4 Liter', 0.75],
    ['a dozen eggs', 12],
  ])('hears the number in %s', (words, number) => {
    expect(saidNumbers(words)).toContain(number);
  });

  it('does not hear numbers in ordinary words', () => {
    expect(saidNumbers('Ananas und Sahne, Seite, Tomaten')).toEqual([]);
  });

  it('an amount counts only with its number, also in a smaller unit', () => {
    expect(amountWasSaid(500, '500 g Spaghetti')).toBe(true);
    expect(amountWasSaid(1500, 'anderthalb Kilo Mehl')).toBe(true);
    expect(amountWasSaid(500, 'ein Pfund Kaffee')).toBe(true);
    expect(amountWasSaid(1000, 'eine Packung Mehl')).toBe(false);
    expect(amountWasSaid(400, '500 g Spaghetti')).toBe(false);
  });

  it('minutes also from hours', () => {
    expect(minutesWereSaid(90, 'anderthalb Stunden')).toBe(true);
    expect(minutesWereSaid(80, 'eine Stunde zwanzig')).toBe(true);
    expect(minutesWereSaid(45, 'eine halbe Stunde')).toBe(false);
  });

  it('finds numbers a text adds', () => {
    expect(unsaidNumbers('Bei 180 °C 20 Minuten backen.', 'dann zwanzig Minuten backen')).toEqual([
      180,
    ]);
  });
});

describe('spoken dates', () => {
  const today = new Date(2026, 11, 22); // a Tuesday
  const calendar = (day: number | null, month: number | null, year: number | null): SpokenDate => ({
    type: 'calendar',
    day,
    month,
    year,
  });
  it.each<[SpokenDate, string | null]>([
    [{ type: 'relative', amount: 1, unit: 'day' }, '2026-12-23'],
    [{ type: 'relative', amount: 2, unit: 'week' }, '2027-01-05'],
    [{ type: 'relative', amount: 2, unit: 'month' }, '2027-02-22'],
    [{ type: 'relative', amount: 1, unit: 'year' }, '2027-12-22'],
    [{ type: 'relative', amount: -3, unit: 'day' }, '2026-12-19'],
    [{ type: 'weekday', weekday: 5 }, '2026-12-25'],
    [{ type: 'weekday', weekday: 1 }, '2026-12-28'],
    [{ type: 'weekday', weekday: 2 }, '2026-12-29'],
    [calendar(15, 3, null), '2027-03-15'],
    [calendar(24, 12, null), '2026-12-24'],
    [calendar(null, 2, 2028), '2028-02-29'],
    [calendar(3, 1, 27), '2027-01-03'],
    [calendar(null, null, 2027), '2027-12-31'],
    [calendar(31, 2, 2027), null],
    [calendar(5, null, null), null],
  ])('%j is %s', (date, expected) => {
    expect(resolveSpokenDate(date, today)).toBe(expected);
  });

  it('a month after the 31st ends with the month', () => {
    const last = new Date(2027, 0, 31);
    expect(resolveSpokenDate({ type: 'relative', amount: 1, unit: 'month' }, last)).toBe(
      '2027-02-28',
    );
  });

  it('refuses a date whose digits were not spoken', () => {
    expect(dateFitsQuote(calendar(15, 3, null), 'bis 15. März')).toBe(true);
    expect(dateFitsQuote(calendar(15, 3, 2027), '15.3.27')).toBe(true);
    expect(dateFitsQuote(calendar(16, 3, null), 'bis 15. März')).toBe(false);
    expect(dateFitsQuote({ type: 'relative', amount: 1, unit: 'day' }, 'bis morgen')).toBe(true);
  });
});
