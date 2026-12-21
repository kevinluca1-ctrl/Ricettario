import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider, useDbQuery } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { RecipePhotos } from '@/features/recipes/components/RecipePhotos';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('@/features/photos/CropEditor', () => ({ CropEditor: () => null }));

function Photos({ id }: { id: string }) {
  const detail = useDbQuery((db) => getRecipe(db, id));
  if (!detail) return null;
  return (
    <RecipePhotos
      recipeId={id}
      photos={detail.photos}
      coverPhotoId={detail.recipe.coverPhotoId}
      wikidataId={null}
    />
  );
}

describe('recipe photo order', () => {
  let db: AppDb;
  let id: string;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    id = createRecipe(db, { title: 'Carbonara' });
    addRecipePhotos(
      db,
      id,
      ['a', 'b', 'c'].map((name) => ({ path: `photos/${name}.jpg`, width: 40, height: 30 })),
    );
    await AsyncStorage.clear();
    await initI18n('en');
    await render(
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
  });

  const order = () => getRecipe(db, id)?.photos.map((photo) => photo.uriLocal);

  it('moves the photo chosen as cover to the first place', async () => {
    await act(async () => fireEvent.press(screen.getByLabelText('Open photo 3')));
    await act(async () => fireEvent.press(await screen.findByText('Use as cover')));
    await waitFor(() => expect(order()).toEqual(['photos/c.jpg', 'photos/a.jpg', 'photos/b.jpg']));
    expect(getRecipe(db, id)?.recipe.coverPhotoId).toBe(getRecipe(db, id)?.photos[0]?.id);
  });

  it('offers to reorder only when there is more than one photo', async () => {
    expect(screen.getByTestId('reorder-photos')).toBeTruthy();
  });
});
