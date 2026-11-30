import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import type { RecipeIngredientRow } from '@/db/repositories/recipes';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const row = (overrides: Partial<RecipeIngredientRow>): RecipeIngredientRow => ({
  id: overrides.rawText ?? 'x',
  recipeId: 'r',
  ingredientId: null,
  rawText: 'x',
  quantity: null,
  unit: null,
  preparation: null,
  groupLabel: null,
  optional: false,
  orderIndex: 0,
  scalingRule: 'linear',
  alternatives: [],
  includeInNutrition: false,
  ...overrides,
});

const rows = [
  row({ rawText: 'Spaghetti', quantity: 400, unit: 'g' }),
  row({ rawText: 'Eggs', quantity: 3, unit: 'pc' }),
  row({ rawText: 'Bay leaf', quantity: 1, unit: 'leaf', scalingRule: 'fixed' }),
  row({ rawText: 'Pepper', unit: 'to_taste' }),
];

async function renderList(language: 'de' | 'en', servings: number) {
  await initI18n(language);
  await render(
    <LanguageProvider initialPreference={language} initialLanguage={language}>
      <PaperProvider theme={lightTheme}>
        <IngredientList ingredients={rows} baseServings={4} servings={servings} />
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('IngredientList', () => {
  it('shows amounts as written for the base servings', async () => {
    await renderList('en', 4);
    expect(screen.getByText('400 g')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('1 leaf')).toBeTruthy();
  });

  it('scales to 7 servings with whole eggs and a fixed bay leaf', async () => {
    await renderList('en', 7);
    expect(screen.getByText('700 g')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('1 leaf')).toBeTruthy();
  });

  it('uses German units and switches to kilograms for big batches', async () => {
    await renderList('de', 12);
    expect(screen.getByText('1,2 kg')).toBeTruthy();
    expect(screen.getByText('9')).toBeTruthy();
    expect(screen.getByText('1 Blatt')).toBeTruthy();
  });
});
