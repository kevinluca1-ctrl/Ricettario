import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import type { NutritionInput } from '@/features/nutrition/computeNutrition';
import { NutritionPanel } from '@/features/nutrition/NutritionPanel';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

// 100 g portion: 400 kcal, 5 g saturated fat, 10 g sugar, 10 g protein
// -> 12.2 + 1.375 + 1.2 - 0.98 = 13.8 -> 14 points.
const food: NutritionInput = {
  rawText: 'Food',
  quantity: 400,
  unit: 'g',
  optional: false,
  ingredient: { densityGPerMl: null, avgUnitWeightG: null, defaultUnit: 'g' },
  nutrition: {
    kcal: 400,
    proteinG: 10,
    fatG: 20,
    satFatG: 5,
    carbsG: 40,
    sugarG: 10,
    fiberG: 2,
    saltG: 1,
  },
};

async function renderPanel() {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <NutritionPanel inputs={[food]} baseServings={4} servings={4} />
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}

describe('WW points', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('are hidden by default', async () => {
    await renderPanel();
    expect(screen.queryByTestId('ww-points')).toBeNull();
  });

  it('show an estimate per portion when switched on in settings', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.showWwPoints, 'true');
    await renderPanel();
    expect(await screen.findByTestId('ww-points')).toHaveTextContent(
      /≈ 14 WW points \(Per portion\)/,
    );
  });
});
