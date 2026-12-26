import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { countRecipes, createRecipe, getRecipe, listRecipes } from '@/db/repositories/recipes';
import { listDrafts } from '@/db/repositories/drafts';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { draftEnvelopeSchema } from '@/features/import/draft';
import { setStep, startChapter, stopGuide } from '@/features/guide/store';
import { setPendingShare } from '@/features/import/shared';
import { pendingTranslation } from '@/features/translation/sourceTexts';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockReplace = jest.fn();
const mockLoadStepPhotos = jest.fn();
const mockPush = jest.fn();
let mockEmail: string | null = null;
const mockReadWithAi = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  readWithAi: (...args: unknown[]) => mockReadWithAi(...args),
}));
jest.mock('@/features/import/coverPhotoClient', () => ({
  downloadCoverPhoto: jest.fn(),
  loadStepPhotos: (...args: unknown[]) => mockLoadStepPhotos(...args),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
}));

function page(name: string): string {
  return readFileSync(join(__dirname, '../features/import/__tests__/fixtures', name), 'utf8');
}

function serve(body: string, status = 200) {
  global.fetch = jest.fn(
    async () => new Response(body, { status, headers: { 'content-type': 'text/html' } }),
  ) as unknown as typeof fetch;
}

async function open(db: AppDb) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <ImportRecipeScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

async function paste(text: string) {
  await press('start-link');
  await act(async () => fireEvent.changeText(screen.getByTestId('import-url'), text));
  await press('import-read');
}

describe('website import screen', () => {
  let db: AppDb;
  const original = global.fetch;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    mockReplace.mockClear();
    mockPush.mockClear();
    mockReadWithAi.mockReset();
    mockEmail = null;
    mockParams = {};
  });
  afterEach(() => {
    global.fetch = original;
  });

  it('goes straight to the review when nothing is unclear, and saves only on Save', async () => {
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');

    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    expect(screen.getByTestId('field-title').props.value).toBe('Spaghetti alla Carbonara');
    expect(countRecipes(db).originals).toBe(0);

    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const [saved] = listRecipes(db, {});
    const detail = getRecipe(db, saved?.id ?? '');
    expect(detail?.recipe.languageOriginal).toBe('it');
    expect(detail?.recipe.sourceAttribution).toContain('GialloZafferano');
    expect(detail?.ingredients.map((row) => row.ingredientId)).toEqual([
      'spaghetti',
      'guanciale',
      'egg_yolk',
      'pecorino_romano',
      'black_pepper',
    ]);
  });

  it('comes back with the corrections after the app was closed, and is saved once', async () => {
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('field-title'), 'Carbonara della mamma'),
    );
    await act(async () => screen.unmount());
    const [draft] = listDrafts(db);
    expect(draft).toMatchObject({ kind: 'import', title: 'Carbonara della mamma' });

    // Without the internet: the page is not read again.
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    mockParams = { draft: draft?.id ?? '' };
    await open(db);
    expect(screen.getByTestId('field-title').props.value).toBe('Carbonara della mamma');
    expect(screen.getByTestId('import-source')).toBeTruthy();
    expect(screen.getByTestId('draft-banner')).toBeTruthy();
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(listDrafts(db)).toEqual([]);
    expect(countRecipes(db).originals).toBe(1);
    const detail = getRecipe(db, listRecipes(db, {})[0]?.id ?? '');
    expect(detail?.recipe).toMatchObject({
      title: 'Carbonara della mamma',
      languageOriginal: 'it',
    });
    expect(detail?.ingredients).toHaveLength(5);
  });

  // Asked for on the phone: a variant could only be typed by hand, never imported.
  it('imports a variant from a link and ties it to the original', async () => {
    const parent = createRecipe(db, { title: 'Carbonara der Familie' });
    mockParams = { target: 'variant', of: parent, variantType: 'regional', summary: 'from Rome' };
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    expect(screen.getByText('Variant of Carbonara der Familie')).toBeTruthy();
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const saved = listRecipes(db, {}).find((recipe) => recipe.id !== parent);
    expect(saved).toMatchObject({ parentRecipeId: parent, variantType: 'regional' });
    expect(getRecipe(db, saved?.id ?? '')?.recipe.variantSummary).toBe('from Rome');
    expect(getRecipe(db, parent)?.recipe.title).toBe('Carbonara der Familie');
  });

  it('turns a new import into a variant on the start screen', async () => {
    const parent = createRecipe(db, { title: 'Tiramisu' });
    await open(db);
    await press('target-variant');
    await press(`pick-${parent}`);
    expect(screen.getByTestId('start-name').props.value).toBe('Tiramisu');
    await press('add-recipe');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/recipe/new',
      params: expect.objectContaining({ target: 'variant', of: parent }),
    });
  });

  it('lays a source in the other language beside the original instead of saving a recipe', async () => {
    const of = createRecipe(
      db,
      {
        title: 'Spaghetti Carbonara',
        ingredients: [{ rawText: 'Eigelb', ingredientId: 'egg_yolk' }],
      },
      { languageOriginal: 'de' },
    );
    mockParams = { target: 'translation', of, to: 'en' };
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    expect(screen.queryByTestId('start-draft')).toBeNull();
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    // The page is Italian: that language counts, not the one that was suggested.
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/recipe/[id]/translate',
        params: { id: of, to: 'it' },
      }),
    );
    expect(pendingTranslation(of, 'it')).toMatchObject({
      'Spaghetti Carbonara': 'Spaghetti alla Carbonara',
      Eigelb: expect.stringMatching(/tuorli/i),
    });
    expect(countRecipes(db).originals).toBe(1);
  });

  it('says so when the source has the language of the original', async () => {
    const of = createRecipe(db, { title: 'Carbonara' }, { languageOriginal: 'it' });
    mockParams = { target: 'translation', of, to: 'en' };
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    await waitFor(() => expect(screen.getByTestId('target-error')).toBeTruthy());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('links "durchwachsener Speck" to bacon without asking, adjective in the preparation', async () => {
    serve(page('eatsmarter-carbonara.html'));
    await open(db);
    await paste('https://eatsmarter.de/rezepte/spaghetti-carbonara');

    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    expect(screen.queryByText('Which ingredient is "durchwachsener Speck"?')).toBeNull();
    await press('save-recipe');
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    const [saved] = listRecipes(db, {});
    expect(getRecipe(db, saved?.id ?? '')?.ingredients[1]).toMatchObject({
      ingredientId: 'bacon',
      rawText: 'Speck',
      preparation: 'durchwachsen',
    });
  });

  it('brings a text along for the lesson about reading a text', async () => {
    mockEmail = 'me@example.com';
    await open(db);
    await act(async () => {
      startChapter('aiText');
      setStep('link');
    });
    expect(screen.getByTestId('guide-ring')).toBeTruthy();
    await press('start-link');
    await act(async () => setStep('paste'));
    await press('guide-example');
    expect(screen.getByTestId('import-url').props.value).toMatch(/^Cucumber salad/);
    await act(async () => setStep('read'));
    expect(screen.getByTestId('import-read-ai')).toBeTruthy();
    await act(async () => stopGuide());
  });

  it('offers only what works without the AI in a lesson about the basics', async () => {
    mockEmail = 'me@example.com';
    await open(db);
    expect(screen.getByTestId('start-draft')).toBeTruthy();
    await act(async () => startChapter('recipe'));
    for (const id of ['draft', 'find', 'dictate', 'files', 'recognize']) {
      expect(screen.queryByTestId(`start-${id}`)).toBeNull();
    }
    expect(screen.getByTestId('add-recipe')).toBeTruthy();
    await act(async () => stopGuide());
    expect(screen.getByTestId('start-draft')).toBeTruthy();
  });

  // F60: a link shared from the browser or WhatsApp opens the import screen already reading it.
  it('saves the step photos when asked, shows how far it is, and says what is missing', async () => {
    const db = await createTestDb();
    runSeed(db);
    serve(page('giallozafferano-tiramisu.html'));
    let finish: (result: { failed: number }) => void = () => undefined;
    mockLoadStepPhotos.mockImplementation((plan, save, { onLoaded }) => {
      save(plan[0].stepId, [
        { path: 'photos/1.jpg', thumbPath: null, width: 214, height: 170, attribution: null },
      ]);
      onLoaded(3);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    setPendingShare({ kind: 'link', url: 'https://ricette.giallozafferano.it/Tiramisu.html' });
    await open(db);
    await waitFor(() => expect(screen.getByTestId('import-step-photos')).toBeTruthy());
    expect(screen.getByText('Also use the step photos (5)')).toBeTruthy();
    await act(async () =>
      fireEvent(screen.getByTestId('import-step-photos-switch'), 'valueChange', true),
    );
    await press('save-recipe');
    await waitFor(() => expect(screen.getByTestId('step-photo-progress')).toBeTruthy());
    expect(screen.getByText('3 of 5 photos. Your recipe is already saved.')).toBeTruthy();
    // The screen drew anew while loading: still one recipe.
    expect(countRecipes(db).originals).toBe(1);
    expect(mockReplace).not.toHaveBeenCalled();
    await act(async () => finish({ failed: 2 }));
    expect(screen.getByText('2 photos could not be loaded. Your recipe is saved.')).toBeTruthy();
    await press('step-photo-continue');
    const id = listRecipes(db, {})[0]?.id ?? '';
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/recipe/[id]', params: { id } });
    expect(getRecipe(db, id)?.steps[0]?.photos).toHaveLength(1);
  });

  it('reads a link that was shared into the app', async () => {
    serve(page('eatsmarter-carbonara.html'));
    setPendingShare({ kind: 'link', url: 'https://eatsmarter.de/rezepte/spaghetti-carbonara' });
    await open(db);
    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());
    expect(global.fetch).toHaveBeenCalled();
  });

  it('opens the review with a draft handed over from a recognised dish', async () => {
    const draft = draftEnvelopeSchema.parse({
      draft: {
        title: { value: 'Lasagne', confidence: 'medium' },
        language: 'en',
        ingredients: [{ rawText: 'Pasta sheets', name: 'Pasta sheets' }],
        source: { kind: 'photo_text', name: 'Photo recognition' },
      },
      reader: 'ai',
      promptVersion: 'recognize-1',
      model: 'x',
      createdAt: 1,
    }).draft;
    setPendingShare({ kind: 'draft', draft });
    await open(db);
    await waitFor(() =>
      expect(
        screen.queryByTestId('import-source') ?? screen.queryByTestId('import-continue'),
      ).toBeTruthy(),
    );
  });

  it('shows shared text for the AI reader without sending it on its own', async () => {
    mockEmail = 'me@example.com';
    setPendingShare({ kind: 'text', text: 'Pancakes: 200 g Mehl, 2 Eier, Milch. Alles braten.' });
    await open(db);
    await waitFor(() => expect(screen.getByTestId('import-read-ai')).toBeTruthy());
    expect(mockReadWithAi).not.toHaveBeenCalled();
  });

  it('shows the original lines on demand', async () => {
    serve(page('giallozafferano-carbonara.html'));
    await open(db);
    await paste('https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html');
    await waitFor(() => expect(screen.getByTestId('import-source')).toBeTruthy());

    expect(screen.queryByTestId('import-original')).toBeNull();
    await press('import-toggle-original');
    expect(screen.getByText('Spaghetti 320 g')).toBeTruthy();
  });

  it('says why a page could not be read and offers typing the recipe in', async () => {
    serve('', 403);
    await open(db);
    await paste('https://www.example.com/recipe');

    await waitFor(() =>
      expect(screen.getByText('This website does not let apps read its pages.')).toBeTruthy(),
    );
    await press('import-type-instead');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/recipe/new',
      params: { title: '' },
    });
  });

  const ABOUT =
    '<html><body><h1>Pancakes</h1><p>200 g flour, 2 eggs, 1 cup of milk. Mix and fry.</p></body></html>';
  const AI_DRAFT = {
    draft: {
      title: { value: 'Pancakes', confidence: 'high' },
      language: 'en',
      ingredients: [{ rawText: '200 g flour', name: 'flour', quantity: 200, unit: 'g' }],
      steps: [{ text: 'Mix and fry.' }],
      source: { kind: 'url', url: 'https://example.com/pancakes' },
    },
    reader: 'ai',
    promptVersion: 'extract-1',
    model: 'claude-sonnet-5-5',
    createdAt: 1,
  };

  it('offers the AI for a page without recipe data and reviews its draft before saving', async () => {
    mockEmail = 'me@example.com';
    serve(ABOUT);
    mockReadWithAi.mockResolvedValue({ ok: true, envelope: draftEnvelopeSchema.parse(AI_DRAFT) });
    await open(db);
    await paste('https://example.com/pancakes');

    await waitFor(() => expect(screen.getByTestId('import-read-ai')).toBeTruthy());
    await press('import-read-ai');
    // "flour" is ambiguous, so the draft goes through the questions like any other import.
    await waitFor(() => expect(screen.getByTestId('import-continue')).toBeTruthy());
    await press('import-continue');
    expect(screen.getByTestId('import-source')).toBeTruthy();
    expect(mockReadWithAi).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://example.com/pancakes', uiLanguage: 'en' }),
    );
    expect(mockReadWithAi.mock.calls[0]?.[0].text).toContain('200 g flour');
    expect(screen.getByTestId('field-title').props.value).toBe('Pancakes');
    expect(countRecipes(db).originals).toBe(0);
  });

  it('asks to sign in first when there is no account', async () => {
    serve(ABOUT);
    await open(db);
    await paste('https://example.com/pancakes');

    await waitFor(() => expect(screen.getByTestId('import-sign-in-hint')).toBeTruthy());
    expect(screen.queryByTestId('import-read-ai')).toBeNull();
    await press('import-sign-in-hint-settings');
    expect(mockPush).toHaveBeenCalledWith('/settings/online');
    expect(mockReadWithAi).not.toHaveBeenCalled();
  });

  it('reads pasted recipe text with the AI and shows its error when it fails', async () => {
    mockEmail = 'me@example.com';
    mockReadWithAi.mockResolvedValue({ ok: false, error: 'ai_not_a_recipe' });
    await open(db);
    await press('start-link');
    await act(async () =>
      fireEvent.changeText(
        screen.getByTestId('import-url'),
        'Pancakes: 200 g flour, 2 eggs, 1 cup of milk. Mix and fry in butter.',
      ),
    );
    await press('import-read-ai');
    await waitFor(() =>
      expect(screen.getByText('The AI found no recipe in this text.')).toBeTruthy(),
    );
    expect(mockReadWithAi.mock.calls[0]?.[0]).toMatchObject({ url: null });
  });
});
