// Calendar days (yyyy-mm-dd in the database) as people type and read them. Pure.
import { resolveSpokenDate } from '@/features/dictation/spokenDate';
import type { Language } from '@/i18n/languages';

/** Day before month in every language of the app: plain "en" would put the month first. */
const LOCALE: Record<Language, string> = { de: 'de-DE', en: 'en-GB', it: 'it-IT' };

/** The calendar day itself, whatever the time zone. */
const utc = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

export const isIsoDate = (text: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = utc(text);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};

/** 31.03.2027 in German, 31/03/2027 in English and Italian: also what the date field shows. */
export const shortDay = (iso: string, language: Language): string =>
  isIsoDate(iso)
    ? new Intl.DateTimeFormat(LOCALE[language], {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(utc(iso))
    : iso;

/** 31. März 2027. */
export const longDay = (iso: string, language: Language): string =>
  new Intl.DateTimeFormat(LOCALE[language], { dateStyle: 'medium', timeZone: 'UTC' }).format(
    utc(iso),
  );

/** The day of a moment, on this phone. */
export const dayOf = (time: number, language: Language): string =>
  new Intl.DateTimeFormat(LOCALE[language], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(time));

export const momentOf = (time: number, language: Language): string =>
  new Intl.DateTimeFormat(LOCALE[language], { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(time),
  );

/**
 * A typed day as yyyy-mm-dd: 31.03.2027, 31/3/27, 31 3 (the next one), 03.2027 (the end of the
 * month, as printed on packs), 31032027 or 2027-03-31. Null for nothing, undefined when it is
 * not a day.
 */
export function parseDay(text: string, today = new Date()): string | null | undefined {
  const typed = text.trim();
  if (typed === '') return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(typed)) {
    const [y = '', m = '', d = ''] = typed.split('-');
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    return isIsoDate(iso) ? iso : undefined;
  }
  const packed = /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(typed);
  const parts = packed ? packed.slice(1) : typed.replace(/[.,/\-\s]+$/, '').split(/[.,/\-\s]+/);
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^\d{1,4}$/.test(part))) {
    return undefined;
  }
  const numbers = parts.map(Number);
  const [first = 0, second = 0, third] = numbers;
  const monthOnly = parts.length === 2 && parts[1]?.length === 4;
  const [day, month, year] = monthOnly ? [null, first, second] : [first, second, third ?? null];
  if (month < 1 || month > 12 || (day !== null && day < 1)) return undefined;
  if (year !== null && year >= 100 && (year < 2000 || year > 2200)) return undefined;
  return resolveSpokenDate({ type: 'calendar', day, month, year }, today) ?? undefined;
}
