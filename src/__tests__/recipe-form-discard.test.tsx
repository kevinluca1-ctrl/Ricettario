import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

// A small stand-in for React Navigation's leave guard: "back" is blocked while
// the guard is on, otherwise it leaves.
const mockGuard: { enabled: boolean; onBlocked?: (e: { data: { action: object } }) => void } = {
  enabled: false,
};
const mockDispatch = jest.fn((action: object) => {
  if (mockGuard.enabled) mockGuard.onBlocked?.({ data: { action } });
  else mockLeft.push(action);
});
const mockLeft: object[] = [];

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: mockDispatch }),
  usePreventRemove: (enabled: boolean, callback: typeof mockGuard.onBlocked) => {
    mockGuard.enabled = enabled;
    mockGuard.onBlocked = callback;
  },
}));

it('leaves for real when the user discards changes', async () => {
  const db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeForm initialValues={toFormValues(null, 'en')} onSubmit={jest.fn()} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );

  await act(async () => fireEvent.changeText(screen.getByTestId('field-title'), 'Risotto'));
  expect(mockGuard.enabled).toBe(true);

  const back = { type: 'GO_BACK' };
  await act(async () => mockDispatch(back));
  expect(screen.getByText('Discard changes?')).toBeTruthy();

  await act(async () => fireEvent.press(screen.getByTestId('discard-changes')));

  expect(mockLeft).toEqual([back]);
  // The guard is off, so the prompt cannot come back.
  expect(mockGuard.enabled).toBe(false);
});
