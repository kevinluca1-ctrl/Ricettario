import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { ThemeField } from '@/features/atlas/components/AtlasFields';
import { TermField } from '@/features/recipes/components/TermPicker';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { addedColors, lightTheme } from '@/theme';

// Grey tags in the form looked as if they were not part of the recipe yet.
it('tags and themes of a recipe are green in the form, the button to add more is not', async () => {
  const db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <TermField
            kind="tag"
            multiple
            label="Tags"
            value={['quick']}
            onChange={() => undefined}
            testID="pick-tags"
          />
          <ThemeField value={['christmas']} onChange={() => undefined} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  const colour = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;
  expect(colour('chosen-quick')).toBe(addedColors(lightTheme).container);
  expect(colour('chosen-christmas')).toBe(addedColors(lightTheme).container);
  expect(colour('pick-tags')).toBe('transparent');
});
