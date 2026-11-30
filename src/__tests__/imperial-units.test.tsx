import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import type { RecipeIngredientRow } from '@/db/repositories/recipes';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const row = (rawText: string, quantity: number, unit: string): RecipeIngredientRow => ({
  id: rawText,
  recipeId: 'r',
  ingredientId: null,
  rawText,
  quantity,
  unit,
  preparation: null,
  groupLabel: null,
  optional: false,
  orderIndex: 0,
  scalingRule: 'linear',
  alternatives: [],
  includeInNutrition: false,
});

it('shows amounts in imperial units when chosen in settings', async () => {
  await AsyncStorage.setItem(SETTING_KEYS.unitSystem, 'imperial');
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <IngredientList
            ingredients={[row('flour', 250, 'g'), row('milk', 250, 'ml'), row('salt', 1, 'tsp')]}
            baseServings={4}
          />
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
  expect(await screen.findByText('9 oz')).toBeTruthy();
  expect(screen.getByText('1 cup')).toBeTruthy();
  expect(screen.getByText('1 tsp (¼ fl oz)')).toBeTruthy();
});
