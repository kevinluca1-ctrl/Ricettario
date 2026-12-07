import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider, useDbQuery } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { RecipePhotos } from '@/features/recipes/components/RecipePhotos';
import claims from '@/features/suggestions/online/__tests__/fixtures/claims-culurgiones.json';
import culurgione from '@/features/suggestions/online/__tests__/fixtures/commons-culurgione.json';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockDownload = jest.fn();
jest.mock('@/features/suggestions/online/commonsClient', () => ({
  ...jest.requireActual('@/features/suggestions/online/commonsClient'),
  downloadCommonsPhoto: (...args: unknown[]) => mockDownload(...args),
}));
jest.mock('@/features/photos/CropEditor', () => ({ CropEditor: () => null }));

const fetchMock = jest.fn(async (url: string) => ({
  ok: true,
  json: async () => (url.startsWith('https://www.wikidata.org/') ? claims : culurgione),
}));

function Photos({ id }: { id: string }) {
  const detail = useDbQuery((db) => getRecipe(db, id));
  if (!detail) return null;
  return (
    <RecipePhotos
      recipeId={id}
      photos={detail.photos}
      coverPhotoId={detail.recipe.coverPhotoId}
      wikidataId={detail.recipe.wikidataId}
    />
  );
}

async function show(db: AppDb, id: string) {
  await initI18n('en');
  return render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <Photos id={id} />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

describe('Commons photo suggestion on the recipe page', () => {
  let db: AppDb;
  let id: string;
  const original = global.fetch;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    id = createRecipe(db, { title: 'Culurgiones', wikidataId: 'Q3699362' });
    await AsyncStorage.clear();
    await AsyncStorage.setItem(SETTING_KEYS.onlineNoticeSeen, 'true');
    fetchMock.mockClear();
    mockDownload.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('offers the photo with its credit and adds it only on "Use as cover"', async () => {
    mockDownload.mockImplementation(async (photo: { attribution: unknown }) => ({
      path: 'photos/commons.jpg',
      thumbPath: null,
      width: 800,
      height: 533,
      attribution: photo.attribution,
    }));
    await show(db, id);
    await waitFor(() => expect(screen.getByTestId('suggested-photo')).toBeTruthy());
    expect(screen.getByTestId('suggested-photo-credit').props.children).toBe(
      'Photo: andria, CC BY-SA 2.0 (Wikimedia Commons)',
    );
    expect(getRecipe(db, id)?.photos).toHaveLength(0);

    await act(async () => fireEvent.press(screen.getByTestId('suggested-photo-use')));
    await waitFor(() => expect(screen.queryByTestId('suggested-photo')).toBeNull());
    const [photo] = getRecipe(db, id)?.photos ?? [];
    expect(photo).toMatchObject({
      uriLocal: 'photos/commons.jpg',
      source: 'wikimedia',
      license: 'CC BY-SA 2.0',
      author: 'andria',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Culurgione.jpg',
    });
    expect(getRecipe(db, id)?.recipe.coverPhotoId).toBe(photo?.id);
  });

  it('keeps a dismissed suggestion hidden, also after reopening', async () => {
    const first = await show(db, id);
    await waitFor(() => expect(screen.getByTestId('suggested-photo')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('suggested-photo-dismiss')));
    expect(screen.queryByTestId('suggested-photo')).toBeNull();
    await first.unmount();

    await show(db, id);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByTestId('suggested-photo')).toBeNull();
    expect(screen.getByTestId('add-first-photo')).toBeTruthy();
  });

  it('shows an error and keeps the card when the download fails', async () => {
    mockDownload.mockRejectedValue(new Error('offline'));
    await show(db, id);
    await waitFor(() => expect(screen.getByTestId('suggested-photo')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('suggested-photo-use')));
    expect(screen.getByTestId('suggested-photo-failed')).toBeTruthy();
    expect(getRecipe(db, id)?.photos).toHaveLength(0);
  });

  it('offers nothing with the switch off, offline, or for recipes not from Wikidata', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.onlineSuggestions, 'false');
    const off = await show(db, id);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(fetchMock).not.toHaveBeenCalled();
    await off.unmount();

    await AsyncStorage.setItem(SETTING_KEYS.onlineSuggestions, 'true');
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const offline = await show(db, id);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByTestId('suggested-photo')).toBeNull();
    await offline.unmount();

    fetchMock.mockClear();
    await show(db, createRecipe(db, { title: 'Own dish' }));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
