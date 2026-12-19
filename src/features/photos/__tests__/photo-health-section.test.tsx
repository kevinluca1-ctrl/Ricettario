import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe } from '@/db/repositories/recipes';
import { photos } from '@/db/schema/tables';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';
import { PhotoHealthSection } from '../PhotoHealthSection';

jest.mock('@/lib/photoFiles', () => ({
  photoFileExists: (path: string) => !path.includes('thumbs/'),
}));

it('shows the photo counts and makes lost thumbnails available again on repair', async () => {
  await initI18n('en');
  const db = await createTestDb();
  const id = createRecipe(db, { title: 'Caprese' });
  addRecipePhotos(db, id, [
    { path: 'photos/a.jpg', thumbPath: 'photos/thumbs/a.jpg', width: 10, height: 10 },
    { path: 'photos/b.jpg', width: 10, height: 10 },
  ]);
  await render(
    <PaperProvider theme={lightTheme}>
      <StaticDatabaseProvider db={db}>
        <PhotoHealthSection />
      </StaticDatabaseProvider>
    </PaperProvider>,
  );
  expect(screen.getByTestId('photo-health-summary').props.children).toBe(
    '2 photos. Waiting for a list thumbnail: 1. Thumbnail file missing: 1. Photo file missing: 0.',
  );
  await fireEvent.press(screen.getByTestId('photo-health-repair'));
  expect(screen.getByText(/Missing thumbnails are made again/)).toBeTruthy();
  expect(
    db
      .select()
      .from(photos)
      .all()
      .every((row) => row.thumbUri === null),
  ).toBe(true);
  expect(screen.getByTestId('photo-health-summary').props.children).toContain(
    'Waiting for a list thumbnail: 2. Thumbnail file missing: 0.',
  );
});
