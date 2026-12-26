import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { getRecipe, listRecipes } from '@/db/repositories/recipes';
import { listDrafts } from '@/db/repositories/drafts';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { draftEnvelopeSchema } from '@/features/import/draft';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { DraftHost } from '@/features/drafts/DraftHost';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockEmail: string | null = null;
const mockReadFilesWithAi = jest.fn();
const mockPickDocument = jest.fn();
const mockScanToFile = jest.fn(async (path: string) => ({
  kind: 'image' as const,
  mediaType: 'image/jpeg' as const,
  data: `data:${path}`,
}));
let mockParams: Record<string, string> = {};
let mockPickerLimit: number | undefined;
let mockPicked: typeof SCANS = [];
const mockDelete = jest.fn();
const SCANS = [
  { path: 'photos/a.jpg', thumbPath: 'photos/thumbs/a.jpg', width: 800, height: 1000 },
  { path: 'photos/b.jpg', thumbPath: 'photos/thumbs/b.jpg', width: 800, height: 1000 },
];

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  readFilesWithAi: (...args: unknown[]) => mockReadFilesWithAi(...args),
}));
jest.mock('@/features/import/filePrep', () => ({
  pickDocument: () => mockPickDocument(),
  scanToFile: (path: string) => mockScanToFile(path),
}));
jest.mock('@/features/photos/usePhotoPicker', () => ({
  usePhotoPicker: (onStored: (photos: typeof SCANS) => void, options: { limit?: number }) => {
    mockPickerLimit = options.limit;
    return {
      fromCamera: async () => onStored([SCANS[0]!]),
      fromGallery: async () => onStored(mockPicked),
      importing: 0,
      error: null,
      clearError: () => undefined,
    };
  },
}));
jest.mock('@/lib/photoFiles', () => ({
  resolvePhotoUri: (path: string) => `file:///${path}`,
  photoFileExists: () => true,
  deletePhotoFiles: (paths: string[]) => mockDelete(paths),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
    canGoBack: () => true,
    back: () => undefined,
  },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

const AI_DRAFT = draftEnvelopeSchema.parse({
  draft: {
    title: { value: 'Torta della nonna', confidence: 'medium' },
    language: 'it',
    servings: { value: 8, confidence: 'high' },
    ingredients: [{ rawText: 'farina', name: 'farina', quantity: 200, unit: 'g' }],
    steps: [{ text: 'Mescolare.' }],
    source: { kind: 'photo_text' },
  },
  reader: 'ai',
  promptVersion: 'extract-2',
  model: 'claude-sonnet-5-5',
  createdAt: 5,
});

async function open(db: AppDb, fresh = true) {
  await initI18n('en');
  const view = await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <DraftHost />
            <ImportRecipeScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
  if (fresh) await press('start-files');
  return view;
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

describe('import from photos and files', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockReplace.mockReset();
    mockReadFilesWithAi.mockReset();
    mockPickDocument.mockReset();
    mockScanToFile.mockClear();
    mockDelete.mockReset();
    mockParams = {};
    mockPicked = SCANS;
    mockEmail = 'me@example.com';
    mockReadFilesWithAi.mockResolvedValue({ ok: true, envelope: AI_DRAFT });
  });

  it('reads a PDF and reviews the draft before anything is saved', async () => {
    mockPickDocument.mockResolvedValue({
      name: 'Oma.pdf',
      file: { kind: 'pdf', data: 'JVBERi0=' },
    });
    await open(db);
    await press('import-files-document');
    expect(screen.getByText('Oma.pdf')).toBeTruthy();
    await press('import-read-files');
    // "farina" is plain flour: nothing to ask before the review.
    await waitFor(() => expect(screen.getByTestId('save-recipe')).toBeTruthy());
    expect(screen.getByTestId('import-source')).toBeTruthy();
    expect(mockReadFilesWithAi).toHaveBeenCalledWith({
      files: [{ kind: 'pdf', data: 'JVBERi0=' }],
      uiLanguage: 'en',
    });
    expect(listRecipes(db)).toHaveLength(0);
  });

  it('sends the scans in the order the user set, and removes a page', async () => {
    await open(db);
    await press('import-files-gallery');
    expect(screen.getByText('Page 2')).toBeTruthy();
    await press('import-page-earlier-1');
    await press('import-read-files');
    await waitFor(() => expect(mockReadFilesWithAi).toHaveBeenCalled());
    expect(mockScanToFile.mock.calls.map((call) => call[0])).toEqual([
      'photos/b.jpg',
      'photos/a.jpg',
    ]);
    expect(mockReadFilesWithAi.mock.calls[0]?.[0].files).toHaveLength(2);
  });

  it('deletes a removed page, and keeps the others until the draft is thrown away', async () => {
    const view = await open(db);
    await press('import-files-gallery');
    await press('import-page-remove-0');
    expect(mockDelete).toHaveBeenCalledWith(['photos/a.jpg']);
    expect(screen.queryByText('Page 2')).toBeNull();
    mockDelete.mockReset();
    await act(async () => view.unmount());
    expect(mockDelete).not.toHaveBeenCalled();
    const [draft] = listDrafts(db);
    mockParams = { draft: draft?.id ?? '' };
    await open(db, false);
    expect(screen.getByText('Page 1')).toBeTruthy();
    await press('draft-discard');
    await press('draft-discard-confirm');
    expect(listDrafts(db)).toEqual([]);
    expect(mockDelete).toHaveBeenCalledWith(['photos/a.jpg', 'photos/b.jpg']);
  });

  // Asked for: a long recipe has more than six pages, and picking them one by one is tedious.
  it('takes ten pages in one go, and says when more were chosen', async () => {
    await open(db);
    expect(mockPickerLimit).toBe(10);
    await press('import-files-camera');
    expect(mockPickerLimit).toBe(9);
    expect(screen.getByText('1 page of 10')).toBeTruthy();
    expect(screen.getByText('Photograph the next page')).toBeTruthy();

    mockPicked = Array.from({ length: 11 }, (_, index) => ({
      path: `photos/${index}.jpg`,
      thumbPath: `photos/thumbs/${index}.jpg`,
      width: 800,
      height: 1000,
    }));
    await press('import-files-gallery');
    expect(screen.getByText('Page 10')).toBeTruthy();
    expect(screen.queryByText('Page 11')).toBeNull();
    expect(screen.getByTestId('import-files-problem')).toHaveTextContent(/first 10 pages/);
    expect(mockDelete).toHaveBeenCalledWith(['photos/9.jpg', 'photos/10.jpg']);
    await press('import-read-files');
    expect(mockReadFilesWithAi.mock.calls[0][0].files).toHaveLength(10);
  });

  it('needs an account to read, and disables the other source while one is chosen', async () => {
    mockEmail = null;
    await open(db);
    await press('import-files-camera');
    expect(screen.getByTestId('import-files-sign-in-hint')).toBeTruthy();
    expect(screen.queryByTestId('import-read-files')).toBeNull();
    expect(screen.getByTestId('import-files-document').props.accessibilityState?.disabled).toBe(
      true,
    );
  });

  it('shows why a file was not taken', async () => {
    mockPickDocument.mockResolvedValue({ error: 'too_large' });
    await open(db);
    await press('import-files-document');
    expect(screen.getByTestId('import-files-problem')).toHaveTextContent(/too large/i);
    expect(screen.queryByTestId('import-document')).toBeNull();
  });

  it('shows the reader error and keeps the pages for another try', async () => {
    mockReadFilesWithAi.mockResolvedValue({ ok: false, error: 'ai_too_large' });
    await open(db);
    await press('import-files-gallery');
    await press('import-read-files');
    await waitFor(() => expect(screen.getByTestId('import-error')).toBeTruthy());
    expect(screen.getByText('Page 1')).toBeTruthy();
  });

  it('shows the scans in the review and saves them with the recipe as imported photos', async () => {
    await open(db);
    await press('import-files-gallery');
    await press('import-read-files');
    await waitFor(() => expect(screen.getByTestId('save-recipe')).toBeTruthy());
    expect(screen.getByTestId('import-scan-1')).toBeTruthy();
    mockDelete.mockReset();
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const id = listRecipes(db)[0]?.id ?? '';
    const photos = getRecipe(db, id)?.photos ?? [];
    expect(photos.map((photo) => [photo.uriLocal, photo.source])).toEqual([
      ['photos/a.jpg', 'import'],
      ['photos/b.jpg', 'import'],
    ]);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('drops the scans from storage when the user chooses not to keep them', async () => {
    await open(db);
    await press('import-files-gallery');
    await press('import-read-files');
    await waitFor(() => expect(screen.getByTestId('save-recipe')).toBeTruthy());
    await act(async () => fireEvent(screen.getByTestId('import-keep-scans'), 'valueChange', false));
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const id = listRecipes(db)[0]?.id ?? '';
    expect(getRecipe(db, id)?.photos).toHaveLength(0);
    expect(mockDelete).toHaveBeenCalledWith(['photos/a.jpg', 'photos/b.jpg']);
  });
});
