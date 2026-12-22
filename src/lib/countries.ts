// Country names and the list to pick from. The names ship with the app: the phone's JavaScript
// engine cannot translate country codes itself.
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';

import { COUNTRY_NAMES } from './countryNames';

/** The country's name in the user's language; the code itself when it is not a known country. */
export function countryName(country: string, language: Language): string {
  const iso = country.toUpperCase();
  return COUNTRY_NAMES[iso]?.[SUPPORTED_LANGUAGES.indexOf(language)] ?? iso;
}

export type Country = { code: string; name: string };

/** Every country, by its name in the user's language. */
export const listCountries = (language: Language): Country[] =>
  Object.keys(COUNTRY_NAMES)
    .map((code) => ({ code, name: countryName(code, language) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
