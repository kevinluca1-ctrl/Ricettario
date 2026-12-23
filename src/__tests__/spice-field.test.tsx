import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { PaperProvider } from 'react-native-paper';

import type { SpiceLevel } from '@/db/schema/types';
import { SpiceField } from '@/features/recipes/components/form/SpiceField';
import { fromFormValues, toFormValues } from '@/features/recipes/form';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const seen: (SpiceLevel | null)[] = [];
function Host() {
  const [value, setValue] = useState<SpiceLevel | null>(null);
  return (
    <SpiceField
      value={value}
      onChange={(next) => {
        seen.push(next);
        setValue(next);
      }}
    />
  );
}
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(async () => {
  seen.length = 0;
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <Host />
    </PaperProvider>,
  );
});

it('starts without a level and explains the one that is chosen', async () => {
  expect(screen.getByTestId('spice-meaning')).toHaveTextContent(/^Not set/);
  expect(screen.queryByTestId('spice-clear')).toBeNull();
  await press('spice-5');
  expect(screen.getByTestId('spice-meaning')).toHaveTextContent(/^Brutal: Carolina Reaper/);
  expect(screen.getByTestId('spice-5')).toBeChecked();
  expect(screen.getByTestId('spice-4')).not.toBeChecked();
});

it('is taken away by the button and by a second tap on the same level', async () => {
  await press('spice-3');
  await press('spice-clear');
  await press('spice-1');
  await press('spice-1');
  expect(seen).toEqual([3, null, 1, null]);
});

it('goes through the form unchanged, set or not', () => {
  const empty = { ...toFormValues(null, 'en'), title: 'Curry' };
  const saved = (level: SpiceLevel | null) => {
    const result = fromFormValues({ ...empty, spiceLevel: level });
    return result.ok ? result.input.spiceLevel : 'failed';
  };
  expect(saved(null)).toBeNull();
  expect(saved(4)).toBe(4);
});
