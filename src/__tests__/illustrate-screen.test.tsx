import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import IllustrateScreen from '../../app/recipe/[id]/illustrate';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams = { id: '' };
const mockIllustrate = jest.fn();
const mockImport = jest.fn();
const mockDelete = jest.fn();
let mockEmail: string | null = 'me@example.com';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  illustrateWithAi: (...args: unknown[]) => mockIllustrate(...args),
}));
jest.mock('@/lib/photoFiles', () => ({
  importPhotoFromBase64: (...args: unknown[]) => mockImport(...args),
  deletePhotoFiles: (...args: unknown[]) => mockDelete(...args),
}));

const DRAWING = {
  image: { mediaType: 'image/jpeg', data: 'A'.repeat(200) },
  promptVersion: 'illustrate-2',
  model: '@cf/black-forest-labs/flux-2-klein-4b',
};

async function open() {
  const db = await createTestDb();
  runSeed(db);
  mockParams.id = createRecipe(db, {
    title: 'Carbonara',
    steps: [{ text: 'Fry the bacon.' }, { text: 'Mix the eggs.' }],
  });
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <IllustrateScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return db;
}

describe('draw steps screen', () => {
  beforeEach(() => {
    mockIllustrate.mockReset();
    mockImport.mockReset();
    mockDelete.mockReset();
    mockEmail = 'me@example.com';
    mockIllustrate.mockResolvedValue({ ok: true, data: DRAWING });
    mockImport.mockResolvedValue({
      path: 'photos/d.jpg',
      thumbPath: null,
      width: 1024,
      height: 1024,
    });
  });

  it('shows a draft labelled as AI and saves nothing until Keep', async () => {
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-draw-0')));
    await waitFor(() => expect(screen.getByTestId('illustrate-image-0')).toBeTruthy());
    expect(mockIllustrate).toHaveBeenCalledWith({ title: 'Carbonara', step: 'Fry the bacon.' });
    expect(screen.getAllByText('AI image, not a real photo').length).toBeGreaterThan(0);
    expect(getRecipe(db, mockParams.id)?.steps[0]?.photos).toHaveLength(0);

    await act(async () => fireEvent.press(screen.getByTestId('illustrate-keep-0')));
    await waitFor(() => expect(screen.getByTestId('illustrate-kept-0')).toBeTruthy());
    const photos = getRecipe(db, mockParams.id)?.steps[0]?.photos ?? [];
    expect(photos).toHaveLength(1);
    expect(photos[0]).toMatchObject({
      source: 'ai_illustration',
      author: '@cf/black-forest-labs/flux-2-klein-4b',
    });
    // A drawing is never the cover on its own.
    expect(getRecipe(db, mockParams.id)?.recipe.coverPhotoId).toBeNull();
  });

  it('discarding a draft saves nothing', async () => {
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-draw-0')));
    await waitFor(() => expect(screen.getByTestId('illustrate-discard-0')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-discard-0')));
    expect(screen.queryByTestId('illustrate-image-0')).toBeNull();
    expect(getRecipe(db, mockParams.id)?.steps[0]?.photos).toHaveLength(0);
    expect(mockImport).not.toHaveBeenCalled();
  });

  it('draws every step and stops at the first failure, keeping what was drawn', async () => {
    mockIllustrate
      .mockResolvedValueOnce({ ok: true, data: DRAWING })
      .mockResolvedValueOnce({ ok: false, error: 'ai_limit' });
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-all')));
    await waitFor(() => expect(screen.getByTestId('illustrate-error')).toBeTruthy());
    expect(screen.getByTestId('illustrate-image-0')).toBeTruthy();
    expect(screen.queryByTestId('illustrate-image-1')).toBeNull();
    expect(mockIllustrate).toHaveBeenCalledTimes(2);
  });

  it('removes the stored file when the photo row cannot be saved', async () => {
    const db = await open();
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-draw-0')));
    await waitFor(() => expect(screen.getByTestId('illustrate-keep-0')).toBeTruthy());
    // The step vanishes between drawing and keeping.
    const stepId = getRecipe(db, mockParams.id)?.steps[0]?.id ?? '';
    db.run(`delete from recipe_steps where id = '${stepId}'` as never);
    await act(async () => fireEvent.press(screen.getByTestId('illustrate-keep-0')));
    await waitFor(() => expect(screen.getByTestId('illustrate-save-failed')).toBeTruthy());
    expect(mockDelete).toHaveBeenCalledWith(['photos/d.jpg']);
  });

  it('needs a sign-in before anything is drawn', async () => {
    mockEmail = null;
    await open();
    expect(screen.getByTestId('illustrate-sign-in')).toBeTruthy();
    expect(screen.getByTestId('illustrate-draw-0').props.accessibilityState?.disabled).toBe(true);
  });
});
