// Sharing very many recipes at once: Android refuses very long texts, and photos use memory.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe } from '@/db/repositories/recipes';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { ShareCollectionSheet } from '@/features/export/components/ShareCollectionSheet';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockCover = jest.fn(async () => null);
const mockShareDocx = jest.fn(async () => undefined);
jest.mock('@/features/export/pdf', () => ({
  coverFor: () => mockCover(),
  renderPdf: jest.fn(),
  shareDocx: () => mockShareDocx(),
  sharePdf: jest.fn(),
}));

let db: AppDb;
const add = (count: number, text: string) =>
  Array.from({ length: count }, (_, i) => {
    const id = createRecipe(db, { title: `Soup ${i}`, steps: [{ text }] });
    addRecipePhotos(db, id, [{ path: `photos/${i}.jpg`, width: 4, height: 3 }]);
    return id;
  });
const show = (ids: string[], onDismiss: () => void) =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <PreferencesProvider>
            <ShareCollectionSheet ids={ids} onDismiss={onDismiss} />
          </PreferencesProvider>
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
const press = (id: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(id));
  });

beforeEach(async () => {
  jest.clearAllMocks();
  await initI18n('en');
  db = await createTestDb();
});

it('says what to do when the text is too long for the share menu', async () => {
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const close = jest.fn();
  await show(add(3, 'Stir. '.repeat(20_000)), close);
  await press('collection-share');
  expect(share).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByTestId('collection-problem')).toHaveTextContent(/PDF or Word/);
  // Another format is another try.
  await press('collection-docx');
  expect(screen.queryByTestId('collection-problem')).toBeNull();
});

it('leaves photos out of a file with very many recipes, and says so', async () => {
  const ids = add(61, 'Stir.');
  await show(ids.slice(0, 2), jest.fn());
  await press('collection-docx');
  expect(screen.queryByText(/photos are left out/)).toBeNull();
  await press('collection-share');
  await waitFor(() => expect(mockShareDocx).toHaveBeenCalledTimes(1));
  expect(mockCover).toHaveBeenCalledTimes(2);

  await screen.unmount();
  mockCover.mockClear();
  await show(ids, jest.fn());
  await press('collection-docx');
  expect(screen.getByText(/With more than 60 recipes, photos are left out/)).toBeTruthy();
  await press('collection-share');
  await waitFor(() => expect(mockShareDocx).toHaveBeenCalledTimes(2));
  expect(mockCover).not.toHaveBeenCalled();
});
