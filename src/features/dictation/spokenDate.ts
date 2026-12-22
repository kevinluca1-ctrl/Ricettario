// Spoken dates as a calendar day: the AI only says what kind of date it heard, the day is worked
// out here (AI never produces final numbers). Pure.
import type { SpokenDate } from '@/features/import/ai/dictateStock';
import { isoDateIn } from '@/features/pantry/stock';

const iso = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const lastDay = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Months keep the day where they can: one month after 31 January is the end of February. */
function monthsFrom(today: Date, months: number): string {
  const index = today.getFullYear() * 12 + today.getMonth() + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return iso(year, month, Math.min(today.getDate(), lastDay(year, month)));
}

/** yyyy-mm-dd, or null when the date is incomplete or does not exist. */
export function resolveSpokenDate(date: SpokenDate | null, today: Date): string | null {
  if (!date) return null;
  if (date.type === 'relative') {
    if (date.unit === 'day') return isoDateIn(date.amount, today);
    if (date.unit === 'week') return isoDateIn(date.amount * 7, today);
    return monthsFrom(today, date.unit === 'year' ? date.amount * 12 : date.amount);
  }
  if (date.type === 'weekday') {
    // Monday is 1. The day itself means the one a week from now.
    const now = today.getDay() || 7;
    return isoDateIn(((date.weekday - now + 6) % 7) + 1, today);
  }
  const { day, month } = date;
  const year = date.year !== null && date.year < 100 ? 2000 + date.year : date.year;
  if (month === null) {
    return year !== null && day === null ? iso(year, 12, 31) : null;
  }
  const build = (y: number) => {
    const last = lastDay(y, month);
    // "March 2027" on a pack means until the end of the month.
    return day !== null && day > last ? null : iso(y, month, day ?? last);
  };
  if (year !== null) return build(year);
  const thisYear = build(today.getFullYear());
  return thisYear !== null && thisYear >= isoDateIn(0, today)
    ? thisYear
    : build(today.getFullYear() + 1);
}

/** No digit of the quote contradicts the date. Words ("morgen", "März") are the reader's to read. */
export function dateFitsQuote(date: SpokenDate, quote: string): boolean {
  const digits = (quote.match(/\d+/g) ?? []).map(Number);
  if (digits.length === 0) return true;
  const parts =
    date.type === 'relative'
      ? [Math.abs(date.amount)]
      : date.type === 'weekday'
        ? []
        : [date.day, date.month, date.year, date.year === null ? null : date.year % 100];
  return digits.every((digit) => parts.includes(digit));
}
