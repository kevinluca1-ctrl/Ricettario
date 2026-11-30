import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { NutritionPanel } from '@/features/nutrition/NutritionPanel';
import type { NutritionInput } from '@/features/nutrition/computeNutrition';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const pasta: NutritionInput = {
  rawText: 'Spaghetti',
  quantity: 400,
  unit: 'g',
  optional: false,
  ingredient: { densityGPerMl: null, avgUnitWeightG: null, defaultUnit: 'g' },
  nutrition: {
    kcal: 350,
    proteinG: 12,
    fatG: 1.5,
    satFatG: 0.3,
    carbsG: 70,
    sugarG: 3,
    fiberG: 3,
    saltG: 0,
  },
};
const secret: NutritionInput = {
  ...pasta,
  rawText: 'Secret spice',
  ingredient: null,
  nutrition: null,
};

async function renderPanel(inputs: NutritionInput[], servings = 4) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <NutritionPanel inputs={inputs} baseServings={4} servings={servings} />
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('NutritionPanel', () => {
  it('shows the four card values per portion', async () => {
    await renderPanel([pasta]);
    expect(screen.getByTestId('nutrition-kcal')).toHaveTextContent('350');
    expect(screen.getByTestId('nutrition-proteinG')).toHaveTextContent('12 g');
    expect(screen.getByTestId('nutrition-carbsG')).toHaveTextContent('70 g');
    expect(screen.getByTestId('nutrition-fatG')).toHaveTextContent('1.5 g');
    expect(screen.queryByTestId('nutrition-completeness')).toBeNull();
  });

  it('shows the whole recipe for the chosen servings', async () => {
    await renderPanel([pasta], 6);
    await act(async () => {
      fireEvent.press(screen.getByText('Whole recipe (6 servings)'));
    });
    expect(screen.getByTestId('nutrition-kcal')).toHaveTextContent('2100');
  });

  it('says how complete the data is and what is missing', async () => {
    await renderPanel([pasta, secret]);
    expect(screen.getByTestId('nutrition-completeness')).toHaveTextContent(
      'Based on 1 of 2 ingredients.',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('nutrition-more'));
    });
    expect(screen.getByText('Secret spice: not linked to the ingredient list')).toBeTruthy();
    expect(screen.getByText('Salt')).toBeTruthy();
  });

  it('explains what to do when nothing can be calculated', async () => {
    await renderPanel([secret]);
    expect(screen.getByText(/Link ingredients to the ingredient list/)).toBeTruthy();
  });
});
