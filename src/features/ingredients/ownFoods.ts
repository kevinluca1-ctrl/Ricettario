// Which names become an ingredient of the user's own, and which names still miss a language
// (docs/adr/0016). Pure.
import type { I18nText } from '@/db/schema/types';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';

const JOINING = new Set(
  'and or und oder bzw. e ed o oppure for für per to taste zum zur nach'.split(' '),
);

/**
 * The name for a new ingredient, or null when the line is more than a name: an amount, a list
 * ("salt and pepper"), a remark. Such a line stays text, so the list is not filled with sentences.
 */
export function ownFoodName(text: string): string | null {
  const name = text.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 40) return null;
  if (/[\d,;:/()[\]"%]/.test(name)) return null;
  const words = name.toLowerCase().split(' ');
  if (words.some((word) => JOINING.has(word))) return null;
  if (words.length > 4 || !/\p{L}{2}/u.test(name)) return null;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const missingLanguages = (names: I18nText): Language[] =>
  SUPPORTED_LANGUAGES.filter((language) => !names[language]?.trim());

/** The name to translate from: any name there is, English first because models know it best. */
export const sourceName = (names: I18nText): string =>
  names.en ?? names.de ?? names.it ?? names.local ?? '';
