import { act, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { LanguageProvider } from '@/i18n/LanguageProvider';

import { useWikidataLookup } from '../useWikidataLookup';
import { CONTACT, fetchJson, savedWikidata, searchWikidata, userAgent } from '../wikidataClient';
import searchCulurgiones from './fixtures/search-culurgiones.json';
import details from './fixtures/sparql-details.json';

jest.mock('expo-constants', () => ({ expoConfig: { version: '1.2.3' } }));

const answer = (url: string) =>
  url.startsWith('https://www.wikidata.org/') ? searchCulurgiones : details;

describe('searchWikidata', () => {
  it('sends the contact in the User-Agent', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ search: [] }) });
    const original = global.fetch;
    global.fetch = fetchMock;
    try {
      await fetchJson('https://www.wikidata.org/w/api.php', new AbortController().signal);
    } finally {
      global.fetch = original;
    }
    expect(userAgent()).toBe(`Ricettario/1.2.3 (${CONTACT})`);
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers['User-Agent']).toBe(userAgent());
    expect(headers['Api-User-Agent']).toBe(userAgent());
  });

  it('runs the search, then one details query for the hits', async () => {
    const urls: string[] = [];
    const dishes = await searchWikidata('culurgiones', 'it', {
      fetch: async (url) => {
        urls.push(url);
        return answer(url);
      },
    });
    expect(urls).toHaveLength(2);
    expect(dishes[0]?.id).toBe('Q3699362');
  });

  it('gives up after the time limit', async () => {
    const never = (_url: string, signal: AbortSignal) =>
      new Promise<unknown>((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted'))),
      );
    await expect(searchWikidata('pavlova', 'en', { fetch: never, timeoutMs: 10 })).rejects.toThrow(
      'aborted',
    );
  });
});

function Probe({ title, enabled, fetch }: { title: string; enabled: boolean; fetch: never }) {
  const dishes = useWikidataLookup(title, enabled, { delayMs: 5, fetch });
  return <Text testID="ids">{dishes.map((dish) => dish.id).join(',')}</Text>;
}

describe('useWikidataLookup', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
  });

  const show = (title: string, enabled: boolean, fetch: jest.Mock) =>
    render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <StaticDatabaseProvider db={db}>
          <Probe title={title} enabled={enabled} fetch={fetch as never} />
        </StaticDatabaseProvider>
      </LanguageProvider>,
    );

  it('looks a name up once and then uses the saved answer', async () => {
    const fetch = jest.fn(async (url: string) => answer(url));
    const first = await show('culurgiones', true, fetch);
    await waitFor(() => expect(first.getByTestId('ids').props.children).toContain('Q3699362'));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(savedWikidata(db, 'culurgiones', 'en')?.[0]?.id).toBe('Q3699362');
    await first.unmount();

    const second = await show('Culurgiones ', true, fetch);
    await waitFor(() => expect(second.getByTestId('ids').props.children).toContain('Q3699362'));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sends nothing when switched off or for fewer than three letters', async () => {
    const fetch = jest.fn(async (url: string) => answer(url));
    for (const [title, enabled] of [
      ['culurgiones', false],
      ['cu', true],
    ] as const) {
      const view = await show(title, enabled, fetch);
      await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
      await view.unmount();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stays quiet offline and does not save the failure', async () => {
    const fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const view = await show('pavlova', true, fetch);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(view.getByTestId('ids').props.children).toBe('');
    expect(savedWikidata(db, 'pavlova', 'en')).toBeNull();
  });
});
