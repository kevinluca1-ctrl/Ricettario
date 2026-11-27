import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import RecipeListScreen from '../../app/(tabs)/index';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-image', () => ({ Image: () => null }));

async function renderList(db: AppDb) {
  const language = await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage={language}>
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeListScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('recipe list screen', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('shows the empty state for a new archive', async () => {
    await renderList(db);
    expect(screen.getByText('Your recipe book is empty')).toBeTruthy();
    expect(screen.queryByTestId('recipe-search')).toBeNull();
  });

  it('lists recipes and searches them', async () => {
    createRecipe(db, {
      title: 'Culurgiones',
      cuisine: 'cuisine.italian',
      course: 'course.first_course',
      cookMin: 90,
    });
    createRecipe(db, { title: 'Stollen', cuisine: 'cuisine.german' });
    await renderList(db);

    expect(screen.getByText('Culurgiones')).toBeTruthy();
    expect(screen.getByText('Italian · First course (pasta, risotto) · 1 h 30 min')).toBeTruthy();
    expect(screen.getByText('Stollen')).toBeTruthy();

    await act(async () => {
      fireEvent.changeText(screen.getByTestId('recipe-search'), 'stol');
    });
    expect(screen.queryByText('Culurgiones')).toBeNull();
    expect(screen.getByText('Stollen')).toBeTruthy();

    await act(async () => {
      fireEvent.changeText(screen.getByTestId('recipe-search'), 'nothing like this');
    });
    expect(screen.getByText('No recipe matches your search or filters.')).toBeTruthy();
  });
});
