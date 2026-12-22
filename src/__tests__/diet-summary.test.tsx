import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { getRecipeNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { DietSummary } from '@/features/diets/DietSummary';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

it('shows fitting diets, allergens and explains the rest', async () => {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, {
    title: 'Carbonara',
    servingsBase: 4,
    ingredients: [
      { rawText: 'Spaghetti', ingredientId: 'spaghetti', quantity: 400, unit: 'g' },
      { rawText: 'Guanciale', ingredientId: 'guanciale', quantity: 150, unit: 'g' },
      { rawText: 'Eigelb', ingredientId: 'egg_yolk', quantity: 4, unit: 'pc' },
      { rawText: 'Pecorino', ingredientId: 'pecorino_romano', quantity: 60, unit: 'g' },
    ],
  });
  await initI18n('de');
  await render(
    <LanguageProvider initialPreference="de" initialLanguage="de">
      <PaperProvider theme={lightTheme}>
        <DietSummary
          inputs={getRecipeNutritionInputs(db, id)}
          rules={listDietDefinitions(db)}
          servings={4}
        />
      </PaperProvider>
    </LanguageProvider>,
  );

  expect(screen.getByText('Laktosefrei')).toBeTruthy();
  expect(screen.queryByText('Vegetarisch')).toBeNull();
  expect(screen.getByTestId('allergen-line')).toHaveTextContent(
    'Allergene (EU 14): Gluten, Eier, Milch.',
  );

  await act(async () => {
    fireEvent.press(screen.getByTestId('diets-why'));
  });
  expect(screen.getByText('Vegetarisch: Passt nicht')).toBeTruthy();
  expect(screen.getAllByText('enthält Guanciale').length).toBeGreaterThan(0);
});
