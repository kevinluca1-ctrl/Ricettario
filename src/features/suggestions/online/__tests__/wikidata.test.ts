/** @jest-environment node */
import { TERM_SEED } from '@/db/seed/terms';

import { matchDishes } from '../../match';
import {
  detailsQuery,
  detailsUrl,
  parseDetails,
  parseSearch,
  SEARCH_LIMIT,
  searchUrl,
  WIKIDATA_CUISINES,
  wikidataCandidates,
  wikidataSuggestion,
  type WikidataDish,
} from '../wikidata';
import searchCulurgiones from './fixtures/search-culurgiones.json';
import searchPavlova from './fixtures/search-pavlova.json';
import details from './fixtures/sparql-details.json';

// Fixtures are live answers from 2026-12-07, trimmed to the fields the app reads.
const order = ['Q3699362', 'Q140654801', 'Q1419824'];
const countries = [
  { id: 'it', isoCode: 'IT' },
  { id: 'nz', isoCode: 'NZ' },
  { id: 'us', isoCode: 'US' },
];

describe('wikidata requests', () => {
  it('sends only the typed name and the language', () => {
    const url = new URL(searchUrl('crème brûlée', 'de'));
    expect(url.origin).toBe('https://www.wikidata.org');
    expect(url.searchParams.get('search')).toBe('crème brûlée');
    expect(url.searchParams.get('language')).toBe('de');
    expect(url.searchParams.get('limit')).toBe(String(SEARCH_LIMIT));
  });

  it('asks only for food and only for valid item ids', () => {
    const query = detailsQuery(['Q1419824', 'Q1 } DELETE {', 'P31']);
    expect(query).toContain('VALUES ?item { wd:Q1419824 }');
    expect(query).toContain('wd:Q2095');
    expect(new URL(detailsUrl(['Q1'])).origin).toBe('https://query.wikidata.org');
  });
});

describe('reading wikidata answers', () => {
  it('reads the search hits in order and ignores anything else', () => {
    expect(parseSearch(searchCulurgiones)).toEqual(['Q3699362', 'Q140654801']);
    expect(parseSearch(searchPavlova)[0]).toBe('Q1419824');
    expect(parseSearch({ error: 'x' })).toEqual([]);
    expect(parseSearch(null)).toEqual([]);
  });

  it('keeps only food, with names, aliases, country and image', () => {
    const dishes = parseDetails(details, order);
    // The algae, family names and the street in the pavlova search are not food.
    expect(dishes.map((dish) => dish.id)).toEqual(['Q3699362', 'Q140654801', 'Q1419824']);
    expect(dishes[0]).toEqual({
      id: 'Q3699362',
      names: { en: 'culurgiones', it: 'culurgiones' },
      aliases: ['Curlujonis', 'Culurjonis'],
      countryIsos: ['IT'],
      image: 'Culurgione.jpg',
    });
    expect(dishes[2]?.image).toBe('Pavlova dessert.JPG');
    expect(parseDetails({ results: {} }, order)).toEqual([]);
  });

  it('merges one dish that comes in several rows', () => {
    const row = (iso: string) => ({
      item: { value: 'http://www.wikidata.org/entity/Q876624' },
      iso: { value: iso },
      labels: { value: 'it|pasta alla carbonara\ten|carbonara' },
    });
    const dishes = parseDetails({ results: { bindings: [row('US'), row('IT')] } }, ['Q876624']);
    expect(dishes).toHaveLength(1);
    expect(dishes[0]?.countryIsos).toEqual(['US', 'IT']);
  });
});

describe('wikidata suggestions', () => {
  const [culurgiones, , pavlova] = parseDetails(details, order) as WikidataDish[];

  it('match typed names, aliases included, after own recipes and the dictionary', () => {
    const matches = matchDishes('culurjonis', [
      ...wikidataCandidates([culurgiones!], 'de'),
      { id: 'd1', source: 'dictionary', label: 'Culurgiones', names: ['Culurjonis'] },
    ]);
    expect(matches.map((match) => match.source)).toEqual(['dictionary', 'wikidata']);
  });

  it('fill title, local name, cuisine and origin from one country', () => {
    expect(wikidataSuggestion(culurgiones!, 'de', countries)).toEqual({
      title: 'Culurgiones',
      dishLocalName: '',
      cuisine: 'cuisine.italian',
      origins: [{ placeId: 'it', role: 'primary' }],
    });
    expect(wikidataSuggestion(pavlova!, 'it', countries)).toEqual({
      title: 'Pavlova',
      dishLocalName: '',
      cuisine: '',
      origins: [{ placeId: 'nz', role: 'primary' }],
    });
  });

  it('leave country and cuisine to the user when Wikidata names several', () => {
    const carbonara: WikidataDish = {
      id: 'Q876624',
      names: { it: 'pasta alla carbonara', en: 'carbonara' },
      aliases: [],
      countryIsos: ['US', 'IT'],
      image: null,
    };
    expect(wikidataSuggestion(carbonara, 'en', countries)).toEqual({
      title: 'Carbonara',
      dishLocalName: '',
      cuisine: '',
      origins: [],
    });
  });

  it('uses the Italian name as local name for an Italian dish', () => {
    const dish: WikidataDish = {
      id: 'Q1',
      names: { de: 'Schweinebraten nach römischer Art', it: 'porchetta' },
      aliases: [],
      countryIsos: ['IT'],
      image: null,
    };
    expect(wikidataSuggestion(dish, 'de', countries).dishLocalName).toBe('Porchetta');
  });

  it('only maps to cuisines that exist in the term library', () => {
    const cuisines = new Set(
      TERM_SEED.filter((term) => term.kind === 'cuisine').map((term) => term.id),
    );
    for (const slug of Object.values(WIKIDATA_CUISINES)) {
      expect(cuisines).toContain(`cuisine.${slug}`);
    }
  });
});
