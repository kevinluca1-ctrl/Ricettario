import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AppState } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import EditRecipeScreen from '../../app/recipe/[id]/edit';
import NewRecipeScreen from '../../app/recipe/new';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { keepDraft, listDrafts } from '@/db/repositories/drafts';
import { createRecipe, getRecipe, updateRecipe, toRecipeInput } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { DraftCards } from '@/features/drafts/components/DraftCards';
import { DraftHost } from '@/features/drafts/DraftHost';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockParams: Record<string, string> = {};
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => ReactElement } }) =>
      options.headerRight?.() ?? null,
  },
  router: {
    back: () => mockBack(),
    canGoBack: () => true,
    push: (to: unknown) => mockPush(to),
    replace: (to: unknown) => mockReplace(to),
  },
  useLocalSearchParams: () => mockParams,
}));

let db: AppDb;

const show = (node: ReactElement) =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>
            <DraftHost />
            {node}
          </StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
const type = (testID: string, text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
const leave = () => act(async () => screen.unmount());

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  mockParams = {};
  for (const mock of [mockBack, mockPush, mockReplace]) mock.mockClear();
});

describe('changes to a saved recipe', () => {
  let id: string;
  beforeEach(() => {
    id = createRecipe(db, { title: 'Risotto', steps: [{ text: 'Stir' }] });
    mockParams = { id };
  });

  it('are there again after leaving without saving, and the recipe is untouched', async () => {
    await show(<EditRecipeScreen />);
    expect(screen.queryByTestId('draft-banner')).toBeNull();
    await type('field-title', 'Risotto verde');
    await leave();
    expect(getRecipe(db, id)?.recipe.title).toBe('Risotto');
    expect(listDrafts(db)).toMatchObject([{ kind: 'edit', recipeId: id, title: 'Risotto verde' }]);

    await show(<EditRecipeScreen />);
    expect(screen.getByTestId('field-title').props.value).toBe('Risotto verde');
    expect(screen.getByTestId('draft-banner')).toBeTruthy();
    await press('save-recipe');
    expect(getRecipe(db, id)?.recipe.title).toBe('Risotto verde');
    expect(listDrafts(db)).toEqual([]);
    await leave();
    expect(listDrafts(db)).toEqual([]);
  });

  it('are written while typing, so a closed app loses nothing', async () => {
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto v');
    await pause(600);
    expect(listDrafts(db)).toMatchObject([{ title: 'Risotto v' }]);
  });

  it('are written at once when another app comes to the front', async () => {
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto x');
    for (const [event, callback] of jest.mocked(AppState.addEventListener).mock.calls) {
      if (event === 'change') callback('background');
    }
    expect(listDrafts(db)).toMatchObject([{ title: 'Risotto x' }]);
  });

  it('include the step that is still being written in its window', async () => {
    await show(<EditRecipeScreen />);
    await press('add-step');
    await type('step-text', 'Add the wine and wait');
    await leave();
    await show(<EditRecipeScreen />);
    expect(screen.getByText(/Add the wine and wait/)).toBeTruthy();
  });

  it('include the ingredient that is still being written in its window', async () => {
    await show(<EditRecipeScreen />);
    await press('add-ingredient');
    await type('ingredient-name', 'saffron');
    await leave();
    await show(<EditRecipeScreen />);
    expect(screen.getByText(/saffron/)).toBeTruthy();
  });

  it('leave no draft when nothing was changed or everything was undone', async () => {
    await show(<EditRecipeScreen />);
    await leave();
    expect(listDrafts(db)).toEqual([]);
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto!');
    await pause(600);
    await type('field-title', 'Risotto');
    await leave();
    expect(listDrafts(db)).toEqual([]);
  });

  it('do not take back what changed in the recipe since', async () => {
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto verde');
    await leave();
    const detail = getRecipe(db, id);
    if (!detail) throw new Error('missing');
    updateRecipe(db, id, { ...toRecipeInput(detail), prepMin: 25 });
    await show(<EditRecipeScreen />);
    await press('save-recipe');
    expect(getRecipe(db, id)?.recipe).toMatchObject({ title: 'Risotto verde', prepMin: 25 });
  });

  it('can be thrown away in the form, after a question', async () => {
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto verde');
    await leave();
    await show(<EditRecipeScreen />);
    await press('draft-discard');
    expect(listDrafts(db)).toHaveLength(1);
    await press('draft-discard-confirm');
    expect(listDrafts(db)).toEqual([]);
    expect(mockBack).toHaveBeenCalledTimes(1);
    await leave();
    expect(listDrafts(db)).toEqual([]);
  });
});

describe('a new recipe', () => {
  it('goes on where it was left, and is saved once', async () => {
    await show(<NewRecipeScreen />);
    await type('field-title', 'Focaccia');
    await leave();
    const [draft] = listDrafts(db);
    if (!draft) throw new Error('missing');
    expect(draft).toMatchObject({ kind: 'new', title: 'Focaccia', recipeId: null });

    mockParams = { draft: draft.id };
    await show(<NewRecipeScreen />);
    expect(screen.getByTestId('field-title').props.value).toBe('Focaccia');
    await press('save-recipe');
    expect(listDrafts(db)).toEqual([]);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  // An own ingredient or place can be deleted while a draft names it.
  it('can still be saved when something it names is gone', async () => {
    const values = {
      title: 'Focaccia',
      ingredients: [{ kind: 'ingredient', rawText: 'Farina di Rita', ingredientId: 'gone' }],
      tags: ['tag.quick', 'tag.christmas'],
      origins: [{ placeId: 'gone', role: 'primary' }],
    };
    const payload = JSON.stringify({ form: { values, base: {}, suggested: {} }, files: [] });
    keepDraft(db, { id: 'd1', kind: 'new', recipeId: null, title: 'Focaccia', payload });
    mockParams = { draft: 'd1' };
    await show(<NewRecipeScreen />);
    await press('save-recipe');
    const { id } = mockReplace.mock.calls[0][0].params;
    const saved = getRecipe(db, id);
    expect(saved?.ingredients.map((row) => row.rawText)).toEqual(['Farina di Rita']);
    // A tag that became part of another one since comes as that one.
    expect(saved?.recipe.tags).toEqual(['tag.under_30_min', 'tag.christmas']);
    expect(saved?.origins).toEqual([]);
    expect(listDrafts(db)).toEqual([]);
  });

  it('stays the variant it was meant to be', async () => {
    const of = createRecipe(db, { title: 'Risotto' });
    mockParams = { target: 'variant', of, variantType: 'personal', title: 'Risotto' };
    await show(<NewRecipeScreen />);
    await type('field-title', 'Risotto rosso');
    await leave();
    const [draft] = listDrafts(db);
    mockParams = { draft: draft?.id ?? '' };
    await show(<NewRecipeScreen />);
    await press('save-recipe');
    const { id } = mockReplace.mock.calls[0][0].params;
    expect(getRecipe(db, id)?.recipe.parentRecipeId).toBe(of);
  });
});

describe('the list of what is not finished', () => {
  it('shows nothing without drafts', async () => {
    await show(<DraftCards />);
    expect(screen.queryByTestId('draft-cards')).toBeNull();
  });

  it('opens a draft, and throws it away after a question', async () => {
    const id = createRecipe(db, { title: 'Risotto' });
    mockParams = { id };
    await show(<EditRecipeScreen />);
    await type('field-title', 'Risotto verde');
    await leave();
    await show(<DraftCards />);
    await press('draft-open-0');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/recipe/[id]/edit', params: { id } });
    await press('draft-remove-0');
    await press('draft-discard-confirm');
    expect(screen.queryByTestId('draft-cards')).toBeNull();
    expect(listDrafts(db)).toEqual([]);
  });
});

it('says that the work is kept, whichever screen comes next', async () => {
  const id = createRecipe(db, { title: 'Risotto' });
  mockParams = { id };
  const tree = (open: boolean) => (
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>
            <DraftHost />
            {open ? <EditRecipeScreen /> : null}
          </StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>
  );
  await render(tree(true));
  await type('field-title', 'Risotto verde');
  await act(async () => screen.rerender(tree(false)));
  expect(screen.getByText(/Your draft is kept/)).toBeTruthy();
});
