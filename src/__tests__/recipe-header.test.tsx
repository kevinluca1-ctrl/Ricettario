import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { RecipeHeader } from '@/features/recipes/components/RecipeHeader';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

// The pesto recipe from the user's screenshot: 15 tags.
const TAGS = [
  'under_30_min',
  'make_ahead',
  'one_pot',
  'budget',
  'family',
  'picnic',
  'sunday_lunch',
  'romantic',
  'homemade_pasta',
  'traditional',
  'light',
  'pasta',
].map((slug) => `tag.${slug}`);

async function renderHeader(spiceLevel: 4 | null = null) {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, {
    title: 'Spaghetti con Pesto alla Genovese',
    cuisine: 'cuisine.italian',
    course: 'course.first_course',
    difficulty: 'easy',
    spiceLevel,
    servingsBase: 4,
    prepMin: 10,
    cookMin: 10,
    restMin: 1,
    tags: TAGS,
  });
  const recipe = getRecipe(db, id)!.recipe;
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <RecipeHeader recipe={recipe} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('RecipeHeader', () => {
  it('shows the spice level only when there is one', async () => {
    await renderHeader();
    expect(screen.queryByText(/Spice/)).toBeNull();
    await renderHeader(4);
    expect(screen.getByText('Very hot')).toBeTruthy();
    expect(screen.getByText('Spice 4 of 5')).toBeTruthy();
  });

  it('shows cuisine and course as one line and the facts panel', async () => {
    await renderHeader();
    expect(screen.getByText('Italian')).toBeTruthy();
    expect(screen.getByText('First course (pasta, risotto)')).toBeTruthy();
    expect(screen.getByText('21 min')).toBeTruthy();
    expect(screen.getByText('Prep 10 · Cook 10 · Rest 1')).toBeTruthy();
    expect(screen.getByText('Easy')).toBeTruthy();
    expect(screen.getByText('servings')).toBeTruthy();
  });

  it('shows six tags in library order and folds the rest', async () => {
    await renderHeader();
    expect(screen.getByText('Under 30 minutes')).toBeTruthy();
    expect(screen.queryByText('Pasta')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('+6 more'));
    });
    expect(screen.getByText('Pasta')).toBeTruthy();
    expect(screen.getByText('Show less')).toBeTruthy();
  });
});
