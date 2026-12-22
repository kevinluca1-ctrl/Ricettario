import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { PaperProvider } from 'react-native-paper';

import { AmountFields } from '@/features/pantry/components/AmountFields';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

function Sample() {
  const [unit, setUnit] = useState<string | null>(null);
  return (
    <AmountFields
      label="Amount"
      quantity="500"
      onQuantity={() => undefined}
      unit={unit}
      onUnit={setUnit}
      testID="amount"
    />
  );
}

const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
const press = (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });

it('opens the units on a tap right after the dialog appeared, and stays open', async () => {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <Sample />
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await press('amount-unit');
  await pause(500);
  await press('amount-unit-g');
  expect(screen.getByTestId('amount-unit-text').props.children).toBe('g');
  // And again right after closing.
  await press('amount-unit');
  await pause(500);
  expect(screen.getByTestId('amount-unit-kg')).toBeTruthy();
});
