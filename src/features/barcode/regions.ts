// Where a barcode was issued and which region of the world the user shops in.
// The GS1 prefix (first digits) names the national GS1 office that gave the number to the
// brand. That is the country of registration, not of production. The number itself is unique
// worldwide, so the region the user picks only decides which product names and languages are
// preferred when the code is looked up; it never changes what the code means.
import type { Gtin } from './gtin';

export const LOOKUP_REGIONS = [
  'de',
  'eu',
  'europe',
  'northAmerica',
  'latinAmerica',
  'asia',
  'middleEast',
  'africa',
  'oceania',
] as const;
export type LookupRegion = (typeof LOOKUP_REGIONS)[number];

/** Germany is where GS1 hands out the numbers for the user's home market: the preselection. */
export const DEFAULT_REGION: LookupRegion = 'de';

/** Country (ISO 3166-1 alpha-2) and Open Food Facts country tag preference per region. */
export const REGION_COUNTRIES: Record<LookupRegion, readonly string[]> = {
  de: ['de'],
  eu: ['de', 'fr', 'it', 'es', 'nl', 'at', 'be', 'pl', 'pt', 'se', 'dk', 'fi', 'ie', 'cz', 'gr'],
  europe: ['gb', 'ch', 'no', 'is', 'rs', 'ua', 'tr', 'al', 'ba'],
  northAmerica: ['us', 'ca'],
  latinAmerica: ['mx', 'br', 'ar', 'cl', 'co', 'pe'],
  asia: ['jp', 'cn', 'kr', 'in', 'th', 'vn', 'id', 'sg', 'ph', 'my', 'tw', 'hk'],
  middleEast: ['il', 'sa', 'ae', 'ir', 'jo', 'lb', 'kw', 'bh'],
  africa: ['za', 'ng', 'ke', 'eg', 'ma', 'tn', 'dz', 'gh'],
  oceania: ['au', 'nz'],
};

const EU = new Set([
  'at',
  'be',
  'bg',
  'hr',
  'cy',
  'cz',
  'dk',
  'ee',
  'fi',
  'fr',
  'de',
  'gr',
  'hu',
  'ie',
  'it',
  'lv',
  'lt',
  'lu',
  'mt',
  'nl',
  'pl',
  'pt',
  'ro',
  'sk',
  'si',
  'es',
  'se',
]);
const OTHER_EUROPE = new Set([
  'gb',
  'ch',
  'no',
  'is',
  'rs',
  'ua',
  'tr',
  'al',
  'ba',
  'me',
  'mk',
  'xk',
  'md',
  'by',
  'ru',
  'am',
  'ge',
  'az',
  'li',
]);
const NORTH_AMERICA = new Set(['us', 'ca']);
const LATIN_AMERICA = new Set([
  'mx',
  'br',
  'ar',
  'cl',
  'co',
  'pe',
  've',
  'uy',
  'py',
  'bo',
  'ec',
  'cu',
  'do',
  'ca-central',
]);
const MIDDLE_EAST = new Set(['il', 'sa', 'ae', 'ir', 'jo', 'lb', 'kw', 'bh', 'sy']);
const AFRICA = new Set([
  'za',
  'gh',
  'sn',
  'mu',
  'ma',
  'dz',
  'ng',
  'ke',
  'ci',
  'tn',
  'tz',
  'eg',
  'ly',
]);
const OCEANIA = new Set(['au', 'nz']);
const ASIA = new Set([
  'jp',
  'cn',
  'kr',
  'kp',
  'in',
  'th',
  'vn',
  'id',
  'sg',
  'ph',
  'my',
  'tw',
  'hk',
  'mo',
  'pk',
  'lk',
  'kh',
  'mn',
  'bn',
  'kg',
  'uz',
  'kz',
  'tj',
  'tm',
]);

/** The region cluster a country belongs to; Germany is its own cluster before the EU. */
export function regionOfCountry(country: string): LookupRegion | null {
  const iso = country.toLowerCase();
  if (iso === 'de') return 'de';
  if (EU.has(iso)) return 'eu';
  if (OTHER_EUROPE.has(iso)) return 'europe';
  if (NORTH_AMERICA.has(iso)) return 'northAmerica';
  if (LATIN_AMERICA.has(iso)) return 'latinAmerica';
  if (MIDDLE_EAST.has(iso)) return 'middleEast';
  if (AFRICA.has(iso)) return 'africa';
  if (OCEANIA.has(iso)) return 'oceania';
  if (ASIA.has(iso)) return 'asia';
  return null;
}

// [first prefix, last prefix, country]; three digit GS1 prefixes. Order does not matter.
const PREFIXES: readonly (readonly [number, number, string])[] = [
  [0, 19, 'us'],
  [30, 39, 'us'],
  [60, 139, 'us'],
  [300, 379, 'fr'],
  [380, 380, 'bg'],
  [383, 383, 'si'],
  [385, 385, 'hr'],
  [387, 387, 'ba'],
  [389, 389, 'me'],
  [390, 390, 'xk'],
  [400, 440, 'de'],
  [450, 459, 'jp'],
  [490, 499, 'jp'],
  [460, 469, 'ru'],
  [470, 470, 'kg'],
  [471, 471, 'tw'],
  [474, 474, 'ee'],
  [475, 475, 'lv'],
  [476, 476, 'az'],
  [477, 477, 'lt'],
  [478, 478, 'uz'],
  [479, 479, 'lk'],
  [480, 480, 'ph'],
  [481, 481, 'by'],
  [482, 482, 'ua'],
  [483, 483, 'tm'],
  [484, 484, 'md'],
  [485, 485, 'am'],
  [486, 486, 'ge'],
  [487, 487, 'kz'],
  [488, 488, 'tj'],
  [489, 489, 'hk'],
  [500, 509, 'gb'],
  [520, 521, 'gr'],
  [528, 528, 'lb'],
  [529, 529, 'cy'],
  [530, 530, 'al'],
  [531, 531, 'mk'],
  [535, 535, 'mt'],
  [539, 539, 'ie'],
  [540, 549, 'be'],
  [560, 560, 'pt'],
  [569, 569, 'is'],
  [570, 579, 'dk'],
  [590, 590, 'pl'],
  [594, 594, 'ro'],
  [599, 599, 'hu'],
  [600, 601, 'za'],
  [603, 603, 'gh'],
  [604, 604, 'sn'],
  [608, 608, 'bh'],
  [609, 609, 'mu'],
  [611, 611, 'ma'],
  [613, 613, 'dz'],
  [615, 615, 'ng'],
  [616, 616, 'ke'],
  [618, 618, 'ci'],
  [619, 619, 'tn'],
  [620, 620, 'tz'],
  [621, 621, 'sy'],
  [622, 622, 'eg'],
  [623, 623, 'bn'],
  [624, 624, 'ly'],
  [625, 625, 'jo'],
  [626, 626, 'ir'],
  [627, 627, 'kw'],
  [628, 628, 'sa'],
  [629, 629, 'ae'],
  [640, 649, 'fi'],
  [690, 699, 'cn'],
  [700, 709, 'no'],
  [729, 729, 'il'],
  [730, 739, 'se'],
  [740, 745, 'ca-central'],
  [746, 746, 'do'],
  [750, 750, 'mx'],
  [754, 755, 'ca'],
  [759, 759, 've'],
  [760, 769, 'ch'],
  [770, 771, 'co'],
  [773, 773, 'uy'],
  [775, 775, 'pe'],
  [777, 777, 'bo'],
  [778, 779, 'ar'],
  [780, 780, 'cl'],
  [784, 784, 'py'],
  [786, 786, 'ec'],
  [789, 790, 'br'],
  [800, 839, 'it'],
  [840, 849, 'es'],
  [850, 850, 'cu'],
  [858, 858, 'sk'],
  [859, 859, 'cz'],
  [860, 860, 'rs'],
  [865, 865, 'mn'],
  [867, 867, 'kp'],
  [868, 869, 'tr'],
  [870, 879, 'nl'],
  [880, 880, 'kr'],
  [884, 884, 'kh'],
  [885, 885, 'th'],
  [888, 888, 'sg'],
  [890, 890, 'in'],
  [893, 893, 'vn'],
  [896, 896, 'pk'],
  [899, 899, 'id'],
  [900, 919, 'at'],
  [930, 939, 'au'],
  [940, 949, 'nz'],
  [955, 955, 'my'],
  [958, 958, 'mo'],
];

/** Prefixes that are not a country: in-store codes, coupons, books, GS1 itself. */
const NON_PRODUCT = [
  [20, 29, 'store'],
  [40, 49, 'store'],
  [50, 59, 'coupon'],
  [200, 299, 'store'],
  [950, 950, 'gs1'],
  [977, 977, 'periodical'],
  [978, 979, 'book'],
  [980, 999, 'coupon'],
] as const;

export type Issuer =
  | { kind: 'country'; country: string; region: LookupRegion | null }
  | { kind: 'store' | 'coupon' | 'gs1' | 'periodical' | 'book' | 'unknown' };

/** Which GS1 office issued the number. For GTIN-14 the packaging digit is skipped. */
export function issuerOf(gtin: Gtin): Issuer {
  const digits = gtin.kind === 'gtin14' ? gtin.code.slice(1) : gtin.code.padStart(13, '0');
  // EAN-8 numbers are issued from the same prefix table, written without the leading zeros.
  const prefix = gtin.kind === 'ean8' ? Number(gtin.code.slice(0, 3)) : Number(digits.slice(0, 3));
  for (const [from, to, kind] of NON_PRODUCT) {
    if (prefix >= from && prefix <= to) return { kind };
  }
  for (const [from, to, country] of PREFIXES) {
    if (prefix >= from && prefix <= to) {
      const iso = country === 'ca-central' ? 'xx' : country;
      return { kind: 'country', country: iso, region: regionOfCountry(country) };
    }
  }
  return { kind: 'unknown' };
}

/** The country's name in the user's language; the code itself where the phone has no names. */
export function countryName(country: string, language: string): string {
  const iso = country.toUpperCase();
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(iso) ?? iso;
  } catch {
    return iso;
  }
}
