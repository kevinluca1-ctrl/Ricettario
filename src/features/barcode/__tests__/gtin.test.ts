/** @jest-environment node */
import { checkDigit, displayGtin, expandUpcE, parseGtin } from '../gtin';
import { countryName } from '@/lib/countries';

import { DEFAULT_REGION, issuerOf, regionOfCountry } from '../regions';

describe('check digit and parsing', () => {
  it('computes the GS1 check digit', () => {
    expect(checkDigit('400638133393')).toBe(1);
    expect(checkDigit('590123412345')).toBe(7);
    expect(checkDigit('03600029145')).toBe(2);
  });

  it('accepts an EAN-13 with spaces and dashes', () => {
    expect(parseGtin('4006381333931')).toEqual({ code: '4006381333931', kind: 'ean13' });
    expect(parseGtin('4 006381 333931')).toEqual({ code: '4006381333931', kind: 'ean13' });
    expect(parseGtin('4006381-333931')?.code).toBe('4006381333931');
  });

  it('turns a UPC-A into the same key as its EAN-13 with a leading zero', () => {
    const upc = parseGtin('036000291452');
    expect(upc).toEqual({ code: '0036000291452', kind: 'upcA' });
    expect(parseGtin('0036000291452')?.code).toBe(upc?.code);
    expect(displayGtin(upc!)).toBe('036000291452');
  });

  it('accepts EAN-8 and GTIN-14, and expands UPC-E', () => {
    expect(parseGtin('96385074')).toEqual({ code: '96385074', kind: 'ean8' });
    expect(parseGtin('10012345678902')?.kind).toBe('gtin14');
    expect(expandUpcE('01234565')).toBe('012345000065');
    expect(parseGtin('01234565')).toEqual({ code: '0012345000065', kind: 'upcE' });
  });

  it('refuses a wrong check digit, wrong length or letters', () => {
    expect(parseGtin('4006381333932')).toBeNull();
    expect(parseGtin('12345')).toBeNull();
    expect(parseGtin('40063813339A1')).toBeNull();
    expect(parseGtin('')).toBeNull();
  });
});

describe('issuing country and region', () => {
  const issuer = (code: string) => issuerOf(parseGtin(code)!);
  it('reads the GS1 prefix of well known products', () => {
    expect(issuer('4006381333931')).toEqual({ kind: 'country', country: 'de', region: 'de' });
    expect(issuer('8076809513722')).toEqual({ kind: 'country', country: 'it', region: 'eu' });
    expect(issuer('3017620422003')).toEqual({ kind: 'country', country: 'fr', region: 'eu' });
    expect(issuer('5000127281752')).toEqual({ kind: 'country', country: 'gb', region: 'europe' });
    expect(issuer('0036000291452')).toEqual({
      kind: 'country',
      country: 'us',
      region: 'northAmerica',
    });
    expect(issuer('4901777018884')).toEqual({ kind: 'country', country: 'jp', region: 'asia' });
    expect(issuer('9310072001234')).toMatchObject({ country: 'au', region: 'oceania' });
    expect(issuer('7891000100103')).toMatchObject({ country: 'br', region: 'latinAmerica' });
  });
  it('knows prefixes that are not a country', () => {
    expect(issuerOf({ code: '2000000000008', kind: 'ean13' })).toEqual({ kind: 'store' });
    expect(issuerOf({ code: '9780306406157', kind: 'ean13' })).toEqual({ kind: 'book' });
  });
  it('puts Germany in its own cluster and preselects it', () => {
    expect(DEFAULT_REGION).toBe('de');
    expect(regionOfCountry('DE')).toBe('de');
    expect(regionOfCountry('FR')).toBe('eu');
    expect(regionOfCountry('zz')).toBeNull();
  });
});

describe('country names', () => {
  it('names a country in the language, or falls back to its code', () => {
    expect(countryName('de', 'en')).toBe('Germany');
    expect(countryName('xx', 'en')).toBe('XX');
  });
});
