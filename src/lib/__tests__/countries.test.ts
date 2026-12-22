/** @jest-environment node */
import { SUPPORTED_LANGUAGES } from '@/i18n/languages';
import { PLACE_SEED } from '@/db/seed/places';

import { countryName, listCountries } from '../countries';

describe('countries', () => {
  it('has a name in every language, in the right order', () => {
    expect(SUPPORTED_LANGUAGES.map((language) => countryName('de', language))).toEqual([
      'Deutschland',
      'Germany',
      'Germania',
    ]);
    expect(listCountries('de').length).toBeGreaterThan(190);
    const names = listCountries('de').map((country) => country.name);
    expect(names.indexOf('Österreich')).toBeLessThan(names.indexOf('Pakistan'));
  });

  it('knows every country of the atlas', () => {
    const known = new Set(listCountries('en').map((country) => country.code));
    const missing = PLACE_SEED.filter((p) => p.isoCode && !known.has(p.isoCode)).map((p) => p.id);
    expect(missing).toEqual([]);
  });
});
