import { dayOf, isIsoDate, longDay, parseDay, shortDay } from '../days';

const today = new Date(2026, 11, 22);

describe('parseDay', () => {
  it.each([
    ['31.03.2027', '2027-03-31'],
    ['31.3.27', '2027-03-31'],
    ['31/03/2027', '2027-03-31'],
    ['31 3 2027', '2027-03-31'],
    ['31,3,2027', '2027-03-31'],
    ['31-03-2027', '2027-03-31'],
    ['31032027', '2027-03-31'],
    ['310327', '2027-03-31'],
    ['2027-03-31', '2027-03-31'],
    ['2027-3-1', '2027-03-01'],
    ['29.02.2028', '2028-02-29'],
    // Without a year: the next one.
    ['24.12.', '2026-12-24'],
    ['1.2', '2027-02-01'],
    // Only a month, as on many packs: until its end.
    ['03.2027', '2027-03-31'],
    ['2/2027', '2027-02-28'],
  ])('reads %s', (text, day) => {
    expect(parseDay(text, today)).toBe(day);
  });

  it.each([
    '31.02.2027',
    '29.02.2027',
    '0.3.2027',
    '1.13.2027',
    '1.1.999',
    '31',
    'soon',
    '1.2.3.4',
  ])('does not take %s for a day', (text) => {
    expect(parseDay(text, today)).toBeUndefined();
  });

  it('knows nothing from not a day', () => {
    expect(parseDay('  ', today)).toBeNull();
  });
});

it('writes days with the day first, and reads its own writing', () => {
  expect(shortDay('2027-03-01', 'de')).toBe('01.03.2027');
  expect(shortDay('2027-03-01', 'en')).toBe('01/03/2027');
  expect(shortDay('2027-03-01', 'it')).toBe('01/03/2027');
  for (const language of ['de', 'en', 'it'] as const) {
    expect(parseDay(shortDay('2027-03-01', language), today)).toBe('2027-03-01');
  }
  expect(longDay('2027-03-01', 'en')).toBe('1 Mar 2027');
  expect(dayOf(new Date(2026, 11, 2, 23, 30).getTime(), 'en')).toBe('02/12/2026');
});

it('checks a stored day', () => {
  expect(isIsoDate('2027-03-31')).toBe(true);
  expect(isIsoDate('2027-02-30')).toBe(false);
  expect(isIsoDate('31.03.2027')).toBe(false);
});
