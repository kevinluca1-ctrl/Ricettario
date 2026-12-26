import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { noDraft } from '@/features/drafts/testing';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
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

async function openForm(db: AppDb, onSubmit = jest.fn()) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeForm
            draft={noDraft}
            initialValues={toFormValues(null, 'en')}
            onSubmit={onSubmit}
          />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return onSubmit;
}

async function type(testID: string, text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

describe('title suggestions in the recipe form', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('offers a known dish and prefills the form as marked suggestions', async () => {
    await openForm(db);
    expect(screen.queryByTestId('title-suggestions')).toBeNull();

    await type('field-title', 'creme brulee');
    expect(screen.getByTestId('title-suggestion-creme_brulee')).toBeTruthy();

    await press('title-suggestion-creme_brulee');
    expect(screen.queryByTestId('title-suggestions')).toBeNull();
    expect(screen.getByTestId('field-title').props.value).toBe('Crème brûlée');
    expect(screen.getByTestId('field-prepMin').props.value).toBe('20');
    for (const field of ['cuisine', 'course', 'difficulty', 'prepMin', 'cookMin', 'origins']) {
      expect(screen.getByTestId(`suggested-${field}`)).toBeTruthy();
    }
    expect(screen.getByTestId('suggested-area-basics')).toBeTruthy();
    expect(screen.getByTestId('suggested-area-kind')).toBeTruthy();
  });

  it('keeps the field the user edits and the area kept, and removes the rest', async () => {
    await openForm(db);
    await type('field-title', 'creme brulee');
    await press('title-suggestion-creme_brulee');

    await type('field-cookMin', '50');
    expect(screen.queryByTestId('suggested-cookMin')).toBeNull();
    expect(screen.getByTestId('suggested-prepMin')).toBeTruthy();

    await press('suggested-area-kind-keep');
    expect(screen.queryByTestId('suggested-course')).toBeNull();
    expect(screen.queryByTestId('suggested-area-kind')).toBeNull();
    expect(screen.getByTestId('suggested-prepMin')).toBeTruthy();

    await press('suggestions-remove');
    expect(screen.queryByTestId('suggestion-bar')).toBeNull();
    expect(screen.getByTestId('field-prepMin').props.value).toBe('');
    expect(screen.getByTestId('field-cookMin').props.value).toBe('50');
    expect(screen.getByTestId('field-title').props.value).toBe('Crème brûlée');
  });

  it('never overwrites typed values and saves kept suggestions', async () => {
    const onSubmit = await openForm(db);
    await press('form-more');
    await type('field-prepMin', '5');
    await type('field-title', 'carbonara');
    await press('title-suggestion-carbonara');
    expect(screen.getByTestId('field-prepMin').props.value).toBe('5');
    expect(screen.queryByTestId('suggested-prepMin')).toBeNull();

    await press('suggestions-keep-all');
    expect(screen.queryByTestId('suggestion-bar')).toBeNull();
    await press('save-recipe');
    const saved = onSubmit.mock.calls[0]?.[0] as RecipeInput;
    expect(saved).toMatchObject({
      title: 'Spaghetti carbonara',
      cuisine: 'cuisine.italian',
      course: 'course.first_course',
      prepMin: 5,
      cookMin: 15,
      origins: [{ placeId: 'it.lazio.roma', role: 'primary' }],
    });
  });

  it('suggests own recipes first', async () => {
    createRecipe(db, { title: 'Carbonara della nonna', cuisine: 'cuisine.italian' });
    await openForm(db);
    await type('field-title', 'carbon');
    const items = screen.getAllByTestId(/^title-suggestion-/);
    expect(items[0]?.props.testID).not.toBe('title-suggestion-carbonara');
    expect(screen.getByText('From your recipes')).toBeTruthy();
  });
});
