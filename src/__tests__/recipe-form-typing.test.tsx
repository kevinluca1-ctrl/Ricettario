import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { noDraft } from '@/features/drafts/testing';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

// The reorder view needs native animation modules; it is not used here.
jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(),
}));

it('keeps each text field mounted while typing, so the keyboard stays open', async () => {
  const db = await createTestDb();
  runSeed(db);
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

  await act(async () => fireEvent.press(screen.getByTestId('form-more')));
  for (const testID of ['field-title', 'field-description', 'field-notes']) {
    const field = screen.getByTestId(testID);
    let text = '';
    for (const char of 'Risotto alla milanese') {
      text += char;
      await act(async () => fireEvent.changeText(screen.getByTestId(testID), text));
      expect(screen.getByTestId(testID)).toBe(field);
    }
  }
});
