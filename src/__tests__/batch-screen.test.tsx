import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { PaperProvider } from 'react-native-paper';

import BatchScreen from '../../app/recipe/batch';
import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listBatch } from '@/db/repositories/batch';
import { listDrafts } from '@/db/repositories/drafts';
import { listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { workOf } from '@/features/batch/batch';
import { BatchWatcher } from '@/features/batch/BatchWatcher';
import { DraftCards } from '@/features/drafts/components/DraftCards';
import { DraftHost } from '@/features/drafts/DraftHost';
import { draftEnvelopeSchema } from '@/features/import/draft';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReadFiles = jest.fn();
const mockLink = jest.fn();
const mockDelete = jest.fn();
let mockBlocked: string | null = null;
let mockParams: Record<string, string> = {};
let mockPath = '/recipe/batch';
let mockShots = 0;
let mockTitle: string | undefined;

const mockShot = () => {
  mockShots += 1;
  return { path: `photos/${mockShots}.jpg`, thumbPath: null, width: 800, height: 1000 };
};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'a@example.com', ready: true }),
}));
jest.mock('@/features/account/useAiAccess', () => ({
  useAiAccess: () => ({ blocked: mockBlocked, ready: true, unlimited: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  readFilesWithAi: (...args: unknown[]) => mockReadFiles(...args),
}));
jest.mock('@/features/import/urlImport', () => ({
  ...jest.requireActual('@/features/import/urlImport'),
  importFromUrl: (...args: unknown[]) => mockLink(...args),
}));
jest.mock('@/features/import/filePrep', () => ({
  documentKind: () => null,
  scanToFile: async (path: string) => ({ kind: 'image', mediaType: 'image/jpeg', data: path }),
}));
jest.mock('@/features/photos/usePhotoPicker', () => ({
  usePhotoPicker: (onStored: (photos: ReturnType<typeof mockShot>[]) => void) => ({
    fromCamera: async () => onStored([mockShot()]),
    fromGallery: async () => onStored([mockShot(), mockShot()]),
    importing: 0,
    error: null,
    clearError: () => undefined,
  }),
}));
jest.mock('@/lib/photoFiles', () => ({
  resolvePhotoUri: (path: string) => `file:///${path}`,
  photoFileExists: () => true,
  deletePhotoFiles: (paths: string[]) => mockDelete(paths),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => mockPath,
  router: {
    replace: (to: unknown) => mockReplace(to),
    push: (to: unknown) => mockPush(to),
    back: () => mockBack(),
    canGoBack: () => true,
  },
  Stack: {
    Screen: ({ options }: { options: { title?: string; headerRight?: () => ReactElement } }) => {
      mockTitle = options.title ?? mockTitle;
      return options.headerRight?.() ?? null;
    },
  },
}));

const read = (title: string, servings: number | null = 4) => ({
  ok: true,
  envelope: draftEnvelopeSchema.parse({
    draft: {
      title: { value: title, confidence: 'high' },
      language: 'en',
      servings: { value: servings, confidence: servings ? 'high' : 'low' },
      ingredients: [{ rawText: '200 g potatoes', name: 'potatoes', quantity: 200, unit: 'g' }],
      steps: [{ text: 'Mix.' }],
      source: { kind: 'photo_text' },
    },
    reader: 'ai',
    promptVersion: 'x',
    model: 'y',
    createdAt: 1,
  }),
});

let db: AppDb;
const show = (node: ReactElement) =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>
            <BatchWatcher />
            <DraftHost />
            {node}
          </StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
const pagesOf = () => listBatch(db).map((row) => workOf(row.payload).pages.length);

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  mockParams = {};
  mockPath = '/recipe/batch';
  mockShots = 0;
  mockBlocked = null;
  for (const mock of [mockReplace, mockPush, mockBack, mockReadFiles, mockLink, mockDelete]) {
    mock.mockReset();
  }
});

describe('collecting', () => {
  it('takes the pages of one recipe, then of the next', async () => {
    await show(<BatchScreen />);
    expect(screen.queryByTestId('batch-read')).toBeNull();
    await press('batch-camera');
    await press('batch-camera');
    expect(screen.getByText('Recipe 1 · 2 pages')).toBeTruthy();
    // The next one starts with a photo right away.
    await press('batch-next');
    expect(screen.getByText('Recipe 2 · 1 page')).toBeTruthy();
    expect(pagesOf()).toEqual([2, 1]);
    expect(screen.getByText('Read 2 recipes')).toBeTruthy();
  });

  it('is there again after leaving, and a tap opens a recipe to add a page', async () => {
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-next');
    await act(async () => screen.unmount());
    await show(<BatchScreen />);
    await press('batch-open-0');
    await press('batch-camera');
    expect(pagesOf()).toEqual([2, 1]);
  });

  it('makes a recipe of each pasted link', async () => {
    await show(<BatchScreen />);
    await press('batch-links');
    await act(async () =>
      fireEvent.changeText(
        screen.getByTestId('batch-links-text'),
        'https://a.example/pane\nhttps://b.example/pasta',
      ),
    );
    await press('batch-links-add');
    expect(screen.getByText('Recipe 1 · a.example')).toBeTruthy();
    expect(screen.getByText('Read 2 recipes')).toBeTruthy();
    expect(screen.getByTestId('batch-links-text').props.value).toBe('');
  });

  it('says so when a text holds no link', async () => {
    await show(<BatchScreen />);
    await press('batch-links');
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('batch-links-text'), 'Nudeln mit Butter'),
    );
    await press('batch-links-add');
    expect(screen.getByTestId('batch-links-problem')).toBeTruthy();
    expect(listBatch(db)).toEqual([]);
  });

  it('stops at ten', async () => {
    await show(<BatchScreen />);
    await press('batch-links');
    const links = Array.from({ length: 12 }, (_, i) => `https://a.example/${i}`).join('\n');
    await act(async () => fireEvent.changeText(screen.getByTestId('batch-links-text'), links));
    await press('batch-links-add');
    expect(listBatch(db)).toHaveLength(10);
    expect(screen.queryByTestId('batch-next')).toBeNull();
    expect(screen.getByTestId('batch-full')).toBeTruthy();
    // What did not fit is still there for the next time.
    expect(screen.getByTestId('batch-links-text').props.value).toBe(
      'https://a.example/10\nhttps://a.example/11',
    );
  });

  it('a recipe without a page left is gone, and so are its files', async () => {
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-page-remove-0');
    expect(listBatch(db)).toEqual([]);
    expect(mockDelete).toHaveBeenCalledWith(['photos/1.jpg']);
  });

  it('asks to sign in before photos are read', async () => {
    mockBlocked = 'ai_sign_in';
    await show(<BatchScreen />);
    await press('batch-camera');
    expect(screen.getByTestId('batch-sign-in')).toBeTruthy();
    expect(screen.queryByTestId('batch-read')).toBeNull();
  });
});

describe('reading and checking', () => {
  const collectThree = async () => {
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-next');
    await press('batch-next');
  };

  it('reads one after the other, and a failure only affects that recipe', async () => {
    mockReadFiles
      .mockResolvedValueOnce(read('Focaccia'))
      .mockResolvedValueOnce({ ok: false, error: 'ai_not_a_recipe' })
      .mockResolvedValueOnce(read('Pesto', null));
    await collectThree();
    await press('batch-read');
    await settle();
    expect(screen.getByText('Focaccia')).toBeTruthy();
    expect(screen.getByText('Ready to check')).toBeTruthy();
    expect(screen.getByText('One question')).toBeTruthy();
    expect(screen.getByText('The AI found no recipe in this text.')).toBeTruthy();

    mockReadFiles.mockResolvedValueOnce(read('Grissini'));
    await press('batch-again-1');
    await settle();
    expect(screen.getByText('Grissini')).toBeTruthy();
    expect(screen.queryByText('The AI found no recipe in this text.')).toBeNull();
  });

  it('leads from one to the next, and back to the list at the end', async () => {
    mockReadFiles.mockResolvedValueOnce(read('Focaccia')).mockResolvedValueOnce(read('Pesto'));
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-next');
    await press('batch-read');
    await settle();
    const [first, second] = listBatch(db);
    await press('batch-check');
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/recipe/import',
      params: { draft: first!.id },
    });
    await act(async () => screen.unmount());

    mockParams = { draft: first!.id };
    await show(<ImportRecipeScreen />);
    expect(screen.getByTestId('field-title').props.value).toBe('Focaccia');
    // It was never opened before, so there is nothing to carry on with.
    expect(screen.queryByTestId('draft-banner')).toBeNull();
    expect(screen.getByText('Save and next')).toBeTruthy();
    // A long title would have no room beside this button.
    expect(mockTitle).toBe('Check');
    await press('save-recipe');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/recipe/import',
      params: { draft: second!.id },
    });
    await act(async () => screen.unmount());

    mockParams = { draft: second!.id };
    await show(<ImportRecipeScreen />);
    expect(screen.getByText('Save')).toBeTruthy();
    await press('save-recipe');
    expect(mockBack).toHaveBeenCalled();
    expect(listRecipes(db).map((recipe) => recipe.title)).toEqual(['Focaccia', 'Pesto']);
    expect(listBatch(db)).toEqual([]);
  });

  it('says that all is done when the last one is saved', async () => {
    mockReadFiles.mockResolvedValue(read('Focaccia'));
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-read');
    await settle();
    await press('batch-remove-0');
    await press('draft-discard-confirm');
    expect(screen.getByTestId('batch-done')).toBeTruthy();
    expect(mockDelete).toHaveBeenCalledWith(['photos/1.jpg']);
    await press('batch-more');
    expect(screen.getByTestId('batch-camera')).toBeTruthy();
  });

  it('goes on after a restart of the app', async () => {
    mockReadFiles.mockReturnValueOnce(new Promise(() => undefined));
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-read');
    await settle();
    expect(screen.getByText('Being read, 1 page')).toBeTruthy();
    await act(async () => screen.unmount());

    mockReadFiles.mockResolvedValueOnce(read('Focaccia'));
    await show(<BatchScreen />);
    await settle();
    expect(screen.getByText('Focaccia')).toBeTruthy();
  });

  it('opens one that could not be read with its link, and keeps it', async () => {
    mockLink.mockResolvedValue({ ok: false, error: 'blocked', url: null });
    await show(<BatchScreen />);
    await press('batch-links');
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('batch-links-text'), 'https://a.example/pane'),
    );
    await press('batch-links-add');
    await press('batch-read');
    await settle();
    expect(screen.getByText('This website does not let apps read its pages.')).toBeTruthy();
    const [row] = listBatch(db);
    await act(async () => screen.unmount());

    mockParams = { draft: row!.id };
    await show(<ImportRecipeScreen />);
    expect(screen.getByTestId('import-url').props.value).toBe('https://a.example/pane');
    await act(async () => screen.unmount());
    expect(listBatch(db)).toMatchObject([{ id: row!.id, batchState: 'failed' }]);
  });

  it('keeps what was corrected in one of them, and its place', async () => {
    mockReadFiles.mockResolvedValueOnce(read('Focaccia'));
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-read');
    await settle();
    const [row] = listBatch(db);
    await act(async () => screen.unmount());
    mockParams = { draft: row!.id };
    await show(<ImportRecipeScreen />);
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('field-title'), 'Focaccia di Rita'),
    );
    await act(async () => screen.unmount());
    await show(<BatchScreen />);
    expect(screen.getByText('Focaccia di Rita')).toBeTruthy();
    expect(screen.getByText('Ready to check')).toBeTruthy();
  });

  it('waits without a connection and says so', async () => {
    mockReadFiles.mockResolvedValueOnce({ ok: false, error: 'ai_offline' });
    await show(<BatchScreen />);
    await press('batch-camera');
    await press('batch-read');
    await settle();
    expect(screen.getByTestId('batch-paused')).toBeTruthy();
    expect(screen.getByText('Waiting')).toBeTruthy();
    mockReadFiles.mockResolvedValueOnce(read('Focaccia'));
    await press('batch-now');
    await settle();
    expect(screen.getByText('Ready to check')).toBeTruthy();
  });

  it('tells somebody who went elsewhere when all are read', async () => {
    mockReadFiles.mockResolvedValue(read('Focaccia'));
    await show(<BatchScreen />);
    await press('batch-camera');
    mockPath = '/';
    await press('batch-read');
    await settle();
    expect(screen.getByText('1 recipe is ready to check')).toBeTruthy();
    await press('batch-ready-open');
    expect(mockPush).toHaveBeenCalledWith('/recipe/batch');
  });
});

it('is one line among the drafts, not ten', async () => {
  mockReadFiles.mockResolvedValue(read('Focaccia'));
  await show(<BatchScreen />);
  await press('batch-camera');
  await press('batch-next');
  await act(async () => screen.unmount());
  expect(listDrafts(db)).toHaveLength(2);
  await show(<DraftCards />);
  expect(screen.queryByTestId('draft-open-0')).toBeNull();
  await press('draft-batch');
  expect(mockPush).toHaveBeenCalledWith('/recipe/batch');
});
