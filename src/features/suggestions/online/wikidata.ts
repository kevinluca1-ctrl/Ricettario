// Wikidata as an online source for title suggestions (docs/PLAN.md 6.10, level 3;
// docs/SOURCES.md). Pure: builds the two requests and reads their answers. Data is CC0.
// Only the typed dish name and the UI language are sent.
import { z } from 'zod';

import type { Language } from '@/i18n/languages';

import type { SuggestibleValues } from '../candidates';
import type { Candidate } from '../match';

/** Search results checked per lookup: the first hit is often a film or a game. */
export const SEARCH_LIMIT = 7;
/** Steps up the "subclass of" chain to reach "food". Unbounded is far too slow. */
const CLASS_DEPTH = 5;
const FOOD = 'Q2095';

const API_URL = 'https://www.wikidata.org/w/api.php';
const SPARQL_URL = 'https://query.wikidata.org/sparql';
const LANGUAGES = ['de', 'en', 'it'] as const;

export type WikidataDish = {
  id: string;
  names: Partial<Record<Language, string>>;
  aliases: string[];
  /** ISO 3166 codes of the countries of origin. Several means Wikidata is not sure. */
  countryIsos: string[];
  /** Commons file name of the main image, for photo suggestions. */
  image: string | null;
};

const ITEM_ID = /^Q\d+$/;

export function searchUrl(name: string, language: Language): string {
  const params = new URLSearchParams({
    action: 'wbsearchentities',
    search: name,
    language,
    uselang: language,
    type: 'item',
    limit: String(SEARCH_LIMIT),
    format: 'json',
    origin: '*',
  });
  return `${API_URL}?${params.toString()}`;
}

const searchSchema = z.object({
  search: z.array(z.object({ id: z.string() })),
});

/** Item ids of the search answer, in Wikidata's order. Nothing usable: none. */
export function parseSearch(json: unknown): string[] {
  const result = searchSchema.safeParse(json);
  if (!result.success) return [];
  return result.data.search.map((hit) => hit.id).filter((id) => ITEM_ID.test(id));
}

/**
 * One query for all hits: keeps only food (an instance or subclass of "food" within
 * a few steps) and reads names, aliases, country codes and the image.
 */
export function detailsQuery(ids: readonly string[]): string {
  const values = ids
    .filter((id) => ITEM_ID.test(id))
    .map((id) => `wd:${id}`)
    .join(' ');
  const steps = Array.from({ length: CLASS_DEPTH - 1 }, () => 'wdt:P279?').join('/');
  const languages = LANGUAGES.map((language) => `"${language}"`).join(', ');
  return `SELECT ?item ?iso ?image
  (GROUP_CONCAT(DISTINCT CONCAT(LANG(?label), "|", ?label); SEPARATOR="\\t") AS ?labels)
  (GROUP_CONCAT(DISTINCT CONCAT(LANG(?alias), "|", ?alias); SEPARATOR="\\t") AS ?aliases)
WHERE {
  VALUES ?item { ${values} }
  FILTER EXISTS { ?item (wdt:P31|wdt:P279)/${steps} wd:${FOOD} . }
  OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) IN (${languages})) }
  OPTIONAL { ?item skos:altLabel ?alias . FILTER(LANG(?alias) IN (${languages})) }
  OPTIONAL { ?item wdt:P495/wdt:P297 ?iso . }
  OPTIONAL { ?item wdt:P18 ?image . }
}
GROUP BY ?item ?iso ?image`;
}

export function detailsUrl(ids: readonly string[]): string {
  const params = new URLSearchParams({ query: detailsQuery(ids), format: 'json' });
  return `${SPARQL_URL}?${params.toString()}`;
}

const valueSchema = z.object({ value: z.string() });
const detailsSchema = z.object({
  results: z.object({
    bindings: z.array(
      z.object({
        item: valueSchema,
        iso: valueSchema.optional(),
        image: valueSchema.optional(),
        labels: valueSchema.optional(),
        aliases: valueSchema.optional(),
      }),
    ),
  }),
});

/** "en|pavlova\tde|Pavlova" -> pairs, only the app's languages. */
function languagePairs(text: string | undefined): [Language, string][] {
  if (!text) return [];
  return text.split('\t').flatMap((part) => {
    const split = part.indexOf('|');
    const language = part.slice(0, split);
    const value = part.slice(split + 1).trim();
    return split > 0 && value && (LANGUAGES as readonly string[]).includes(language)
      ? [[language as Language, value]]
      : [];
  });
}

function fileName(imageUri: string | undefined): string | null {
  if (!imageUri) return null;
  const last = imageUri.split('/').pop();
  if (!last) return null;
  try {
    return decodeURIComponent(last);
  } catch {
    return null;
  }
}

/**
 * The dishes in the answer, in the order of `searchOrder`. One item can come in
 * several rows (one per country or image); they are merged.
 */
export function parseDetails(json: unknown, searchOrder: readonly string[]): WikidataDish[] {
  const result = detailsSchema.safeParse(json);
  if (!result.success) return [];
  const byId = new Map<string, WikidataDish>();
  for (const row of result.data.results.bindings) {
    const id = row.item.value.split('/').pop() ?? '';
    if (!ITEM_ID.test(id)) continue;
    const dish = byId.get(id) ?? { id, names: {}, aliases: [], countryIsos: [], image: null };
    for (const [language, label] of languagePairs(row.labels?.value)) {
      dish.names[language] ??= label;
    }
    for (const [, alias] of languagePairs(row.aliases?.value)) {
      if (!dish.aliases.includes(alias)) dish.aliases.push(alias);
    }
    const iso = row.iso?.value.toUpperCase();
    if (iso && /^[A-Z]{2}$/.test(iso) && !dish.countryIsos.includes(iso)) {
      dish.countryIsos.push(iso);
    }
    dish.image ??= fileName(row.image?.value);
    byId.set(id, dish);
  }
  const rank = (id: string) => {
    const index = searchOrder.indexOf(id);
    return index === -1 ? searchOrder.length : index;
  };
  return [...byId.values()]
    .filter((dish) => Object.keys(dish.names).length > 0)
    .sort((a, b) => rank(a.id) - rank(b.id));
}

/** Wikidata writes common nouns in lower case ("pavlova"); a recipe title starts capitalised. */
function capitalized(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** Name in the UI language, else English, Italian, German; first letter capitalised. */
export function wikidataLabel(dish: WikidataDish, language: Language): string {
  return capitalized(dish.names[language] ?? dish.names.en ?? dish.names.it ?? dish.names.de ?? '');
}

export function wikidataCandidates(
  dishes: readonly WikidataDish[],
  language: Language,
): Candidate[] {
  return dishes.map((dish) => ({
    id: dish.id,
    source: 'wikidata',
    label: wikidataLabel(dish, language),
    names: [...Object.values(dish.names), ...dish.aliases],
  }));
}

/** Countries whose cuisine has its own term in the library. */
const CUISINE_BY_ISO: Readonly<Record<string, string>> = {
  IT: 'italian',
  DE: 'german',
  AT: 'austrian',
  CH: 'swiss',
  FR: 'french',
  ES: 'spanish',
  PT: 'portuguese',
  GR: 'greek',
  TR: 'turkish',
  IR: 'persian',
  IN: 'indian',
  CN: 'chinese',
  JP: 'japanese',
  KR: 'korean',
  TH: 'thai',
  VN: 'vietnamese',
  US: 'american',
  MX: 'mexican',
  GB: 'british_irish',
  IE: 'british_irish',
};

/** Countries whose own language the app has: their name is the dish's local name. */
const LOCAL_LANGUAGE_BY_ISO: Readonly<Record<string, Language>> = { IT: 'it', DE: 'de', AT: 'de' };

export type CountryPlace = { id: string; isoCode: string | null };

/**
 * What a Wikidata dish suggests for the form. Country and cuisine only when Wikidata
 * names exactly one country of origin; with several, the user decides.
 */
export function wikidataSuggestion(
  dish: WikidataDish,
  language: Language,
  countries: readonly CountryPlace[],
): Partial<SuggestibleValues> {
  const title = wikidataLabel(dish, language);
  const iso = dish.countryIsos.length === 1 ? dish.countryIsos[0] : undefined;
  const place = iso ? countries.find((country) => country.isoCode === iso) : undefined;
  const cuisine = iso ? CUISINE_BY_ISO[iso] : undefined;
  const localLanguage = iso ? LOCAL_LANGUAGE_BY_ISO[iso] : undefined;
  const local = localLanguage ? dish.names[localLanguage] : undefined;
  const localName = local ? capitalized(local) : undefined;
  return {
    title,
    dishLocalName: localName && localName !== title ? localName : '',
    cuisine: cuisine ? `cuisine.${cuisine}` : '',
    origins: place ? [{ placeId: place.id, role: 'primary' }] : [],
  };
}

export { CUISINE_BY_ISO as WIKIDATA_CUISINES };
