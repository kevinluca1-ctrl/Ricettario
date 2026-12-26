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

async function openForm(db: AppDb) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeForm
            draft={noDraft}
            initialValues={toFormValues(null, 'en')}
            onSubmit={jest.fn()}
          />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

async function type(testID: string, text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
}

async function press(testID: string) {
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
}

/** Opens the ingredient dialog and links the row to the seeded onion. */
async function addOnion() {
  await press('add-ingredient');
  await type('ingredient-name', 'onio');
  await act(async () => fireEvent.press(screen.getByText('Onion')));
}

describe('smart ingredient rows', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    // Half an onion per serving, usually finely chopped.
    const onion = (quantity: number, preparation: string) => ({
      rawText: 'Onion',
      ingredientId: 'onion',
      quantity,
      unit: 'pc' as const,
      preparation,
    });
    createRecipe(db, { title: 'Sugo', servingsBase: 4, ingredients: [onion(2, 'finely chopped')] });
    createRecipe(db, { title: 'Soffritto', servingsBase: 2, ingredients: [onion(1, 'diced')] });
    createRecipe(db, { title: 'Ragù', servingsBase: 6, ingredients: [onion(3, 'finely chopped')] });
  });

  it('offers the usual amount for the servings and the usual preparations', async () => {
    await openForm(db);
    await addOnion();

    expect(screen.getByText('Usually in your recipes')).toBeTruthy();
    expect(screen.getByText('2 for 4 servings')).toBeTruthy();
    expect(screen.getByTestId('ingredient-usage-preparation-0')).toHaveTextContent(
      'finely chopped',
    );
    expect(screen.getByTestId('ingredient-usage-preparation-1')).toHaveTextContent('diced');
    // Nothing is filled in before a chip is tapped.
    expect(screen.getByTestId('ingredient-quantity').props.value).toBe('');

    await press('ingredient-usage-amount');
    expect(screen.getByTestId('ingredient-quantity').props.value).toBe('2');
    await press('ingredient-usage-preparation-0');
    expect(screen.getByDisplayValue('finely chopped')).toBeTruthy();
    // Both are set now, so there is nothing left to offer.
    expect(screen.queryByTestId('ingredient-usage')).toBeNull();
  });

  // Seen in the lesson about scrambled eggs: "Eier" offered only egg noodles.
  it('offers the food that is meant first, and keeps the form that was typed', async () => {
    await openForm(db);
    await press('add-ingredient');
    await type('ingredient-name', 'Eier');
    await act(async () => fireEvent.press(screen.getByText('Egg')));
    expect(screen.getByTestId('ingredient-name').props.value).toBe('Eier');
    expect(screen.getByText('Linked to the ingredient list')).toBeTruthy();
  });

  it('follows the servings of the recipe', async () => {
    await openForm(db);
    await type('field-servings', '6');
    await addOnion();
    expect(screen.getByText('3 for 6 servings')).toBeTruthy();
  });

  it('never offers an amount over one the user typed', async () => {
    await openForm(db);
    await press('add-ingredient');
    await type('ingredient-quantity', '5');
    await type('ingredient-name', 'onio');
    await act(async () => fireEvent.press(screen.getByText('Onion')));
    expect(screen.queryByTestId('ingredient-usage-amount')).toBeNull();
    expect(screen.getByTestId('ingredient-usage-preparation-0')).toBeTruthy();
    expect(screen.getByTestId('ingredient-quantity').props.value).toBe('5');
  });

  it('shows nothing for a row that is not linked to a known ingredient', async () => {
    await openForm(db);
    await press('add-ingredient');
    await type('ingredient-name', 'Something special');
    expect(screen.queryByTestId('ingredient-usage')).toBeNull();
  });
});
