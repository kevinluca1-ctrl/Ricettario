import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { noDraft } from '@/features/drafts/testing';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { readSetting, SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

// Fregolotta (a Venetian crumble cake) is not in the dish dictionary.
const SEARCH = { search: [{ id: 'Q3750312' }, { id: 'Q5' }] };
const DETAILS = {
  results: {
    bindings: [
      {
        item: { value: 'http://www.wikidata.org/entity/Q3750312' },
        iso: { value: 'IT' },
        labels: { value: 'it|Fregolotta\ten|Fregolotta' },
      },
    ],
  },
};

const fetchMock = jest.fn(async (url: string) => ({
  ok: true,
  json: async () => (url.startsWith('https://www.wikidata.org/') ? SEARCH : DETAILS),
}));

async function openForm(db: AppDb, onSubmit = jest.fn()) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <RecipeForm
              draft={noDraft}
              initialValues={toFormValues(null, 'en')}
              onSubmit={onSubmit}
            />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

async function type(testID: string, text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

describe('Wikidata suggestions in the recipe form', () => {
  let db: AppDb;
  const original = global.fetch;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    fetchMock.mockClear();
    await AsyncStorage.clear();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('asks once before going online, then suggests a dish from Wikidata', async () => {
    await openForm(db);
    await type('field-title', 'fregolott');
    expect(screen.getByTestId('online-notice')).toBeTruthy();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 900)));
    expect(fetchMock).not.toHaveBeenCalled();

    await press('online-notice-allow');
    expect(screen.queryByTestId('online-notice')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('title-suggestion-Q3750312')).toBeTruthy(), {
      timeout: 3000,
    });
    expect(screen.getByText('From Wikidata')).toBeTruthy();
    expect(await readSetting(SETTING_KEYS.onlineNoticeSeen)).toBe('true');

    await press('title-suggestion-Q3750312');
    expect(screen.getByTestId('field-title').props.value).toBe('Fregolotta');
    expect(screen.getByTestId('suggested-cuisine')).toBeTruthy();
    expect(screen.getByTestId('suggested-origins')).toBeTruthy();
    expect(screen.getAllByLabelText('From Wikidata').length).toBeGreaterThan(0);
  });

  it('turns online suggestions off with "Not now"', async () => {
    await openForm(db);
    await type('field-title', 'fregolott');
    await press('online-notice-not-now');
    expect(screen.queryByTestId('online-notice')).toBeNull();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 900)));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await readSetting(SETTING_KEYS.onlineSuggestions)).toBe('false');
  });

  it('does not go online when the dictionary already knows the dish', async () => {
    await openForm(db);
    await type('field-title', 'creme brulee');
    expect(screen.getByTestId('title-suggestion-creme_brulee')).toBeTruthy();
    expect(screen.queryByTestId('online-notice')).toBeNull();
  });

  // Phone bug: Wikidata names are lower case ("pavlova"), and the title kept that.
  it('starts the title with a capital letter', async () => {
    const lower = {
      results: {
        bindings: [
          {
            item: { value: 'http://www.wikidata.org/entity/Q3750312' },
            iso: { value: 'IT' },
            labels: { value: 'it|fregolotta\ten|fregolotta' },
          },
        ],
      },
    };
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => (url.startsWith('https://www.wikidata.org/') ? SEARCH : lower),
    }));
    await AsyncStorage.setItem(SETTING_KEYS.onlineNoticeSeen, 'true');
    await openForm(db);
    await type('field-title', 'fregolott');
    await waitFor(() => expect(screen.getByTestId('title-suggestion-Q3750312')).toBeTruthy(), {
      timeout: 3000,
    });
    expect(screen.getByText('Fregolotta')).toBeTruthy();
    await press('title-suggestion-Q3750312');
    expect(screen.getByTestId('field-title').props.value).toBe('Fregolotta');
  });

  // Phone bug: the photo suggestion worked only once. A second recipe of the same dish
  // was picked from the own recipes, which did not pass on the Wikidata item.
  it('keeps the Wikidata item when the dish is picked from the own recipes', async () => {
    createRecipe(db, { title: 'Fregolotta', wikidataId: 'Q3750312' });
    const onSubmit = jest.fn();
    await openForm(db, onSubmit);
    await type('field-title', 'fregolot');
    const own = screen.getAllByTestId(/^title-suggestion-/)[0];
    await act(async () => fireEvent.press(own!));
    await press('save-recipe');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ wikidataId: 'Q3750312' }));
  });

  // Phone bug: only pavlova got a photo suggestion. Dictionary dishes had no Wikidata
  // item, so recipes made from them could not be offered a photo.
  it('passes on the Wikidata item of a dictionary dish', async () => {
    const onSubmit = jest.fn();
    await openForm(db, onSubmit);
    await type('field-title', 'creme brulee');
    await press('title-suggestion-creme_brulee');
    await press('save-recipe');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ wikidataId: 'Q312839' }));
  });
});
