import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import RecipeListScreen from '../../app/(tabs)/index';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { createVariant } from '@/db/repositories/variants';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

import { router } from 'expo-router';
import type { ReactNode } from 'react';

// Render the header actions inline so tests can press them.
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Tabs: {
    Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) =>
      options?.headerRight ? options.headerRight() : null,
  },
}));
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
    expect(screen.getByText('Italian · First course (pasta, risotto)')).toBeTruthy();
    expect(screen.getByText('1 h 30 min')).toBeTruthy();
    expect(screen.getByText('2 recipes')).toBeTruthy();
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

  it('shows a variant as a pill on its original, not as a second card', async () => {
    const parent = createRecipe(db, { title: 'Lasagne', cuisine: 'cuisine.italian' });
    const child = createVariant(db, parent, {
      variantType: 'dietary',
      title: 'Lasagne (vegan)',
      variantSummary: null,
    });
    createVariant(db, parent, {
      variantType: 'personal',
      title: 'Lasagne (mine)',
      variantSummary: null,
    });
    await renderList(db);
    expect(screen.getByText('Lasagne')).toBeTruthy();
    expect(screen.queryByText('Lasagne (vegan)')).toBeNull();
    expect(screen.queryByTestId(`recipe-${child}`)).toBeNull();
    expect(screen.getByText('2 variants')).toBeTruthy();
    expect(screen.getByText('1 recipe')).toBeTruthy();

    // A search that only matches the variant shows it, saying what it is a variant of.
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('recipe-search'), 'mine');
    });
    expect(screen.getByText('Lasagne (mine)')).toBeTruthy();
    expect(screen.getByText('Variant of Lasagne')).toBeTruthy();
  });

  it('opens a random recipe that matches the current search', async () => {
    createRecipe(db, { title: 'Culurgiones' });
    const stollen = createRecipe(db, { title: 'Stollen' });
    await renderList(db);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('recipe-search'), 'stol');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('random-recipe'));
    });
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/recipe/[id]',
      params: { id: stollen },
    });
  });

  it('shows a message when no recipe matches', async () => {
    createRecipe(db, { title: 'Culurgiones' });
    await renderList(db);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('recipe-search'), 'zzz');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('random-recipe'));
    });
    expect(screen.getByText('There is no recipe to pick from.')).toBeTruthy();
  });

  it('filters by nutrition per portion', async () => {
    createRecipe(db, {
      title: 'Carbonara',
      ingredients: [
        { rawText: 'Spaghetti', ingredientId: 'spaghetti', quantity: 400, unit: 'g' },
        { rawText: 'Guanciale', ingredientId: 'guanciale', quantity: 150, unit: 'g' },
      ],
    });
    createRecipe(db, {
      title: 'Steak',
      servingsBase: 2,
      ingredients: [{ rawText: 'Steak', ingredientId: 'beef_steak', quantity: 500, unit: 'g' }],
    });
    await renderList(db);
    expect(screen.getByText('Carbonara')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('open-filters'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('filter-nutrition'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('range-proteinG'), '30');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('range-apply'));
    });

    expect(screen.queryByText('Carbonara')).toBeNull();
    expect(screen.getByText('Steak')).toBeTruthy();
    expect(screen.getByText('Nutrition (1 limit)')).toBeTruthy();
  });

  describe('smart search', () => {
    const type = async (text: string) => {
      await act(async () => {
        fireEvent.changeText(screen.getByTestId('recipe-search'), text);
      });
    };

    it('finds a recipe despite a typo, umlauts typed as ae, and by ingredient', async () => {
      createRecipe(db, {
        title: 'Käsespätzle',
        ingredients: [{ rawText: 'Bergkäse', quantity: 200, unit: 'g' }],
      });
      createRecipe(db, { title: 'Carbonara' });
      await renderList(db);
      await type('Kaesespaetzle');
      expect(screen.getByText('Käsespätzle')).toBeTruthy();
      expect(screen.queryByText('Carbonara')).toBeNull();
      await type('carbonra');
      expect(screen.getByText('Carbonara')).toBeTruthy();
      await type('bergkase');
      expect(screen.getByText('Käsespätzle')).toBeTruthy();
    });

    it('turns a cuisine word and a time limit into removable chips', async () => {
      createRecipe(db, { title: 'Lasagne', cuisine: 'cuisine.italian', cookMin: 20 });
      createRecipe(db, { title: 'Roast', cuisine: 'cuisine.italian', cookMin: 90 });
      createRecipe(db, { title: 'Schnitzel', cuisine: 'cuisine.german', cookMin: 20 });
      await renderList(db);
      await type('italian under 30 min');
      expect(screen.getByText('Lasagne')).toBeTruthy();
      expect(screen.queryByText('Roast')).toBeNull();
      expect(screen.queryByText('Schnitzel')).toBeNull();
      expect(screen.getByTestId('intent-time')).toBeTruthy();
      expect(screen.getByTestId('intent-cuisine:cuisine.italian')).toBeTruthy();
    });

    it('lists matching settings and actions under the recipes', async () => {
      createRecipe(db, { title: 'Pasta' });
      await renderList(db);
      await type('backup');
      expect(screen.getByTestId('app-result-backup')).toBeTruthy();
      await act(async () => {
        fireEvent.press(screen.getByTestId('app-result-backup'));
      });
      expect(router.push).toHaveBeenCalledWith('/settings/data');
    });

    it('sorts by quickest and filters favourites with the quick chips', async () => {
      createRecipe(db, { title: 'Slow', cookMin: 120 });
      createRecipe(db, { title: 'Fast', cookMin: 5 });
      await renderList(db);
      await act(async () => {
        fireEvent.press(screen.getByTestId('quick-fast'));
      });
      expect(screen.getByText('Fast')).toBeTruthy();
      expect(screen.queryByText('Slow')).toBeNull();
      await act(async () => {
        fireEvent.press(screen.getByTestId('quick-favorite'));
      });
      expect(screen.queryByText('Fast')).toBeNull();
    });
  });

  // Found on the phone: a tap on "1 variant" only opened the original.
  it('opens the original and its variants from the pill, and each of them from there', async () => {
    const parent = createRecipe(db, { title: 'Tiramisu' });
    const child = createVariant(db, parent, {
      variantType: 'personal',
      title: 'Tiramisu della tradizione',
      variantSummary: 'with Marsala',
    });
    await renderList(db);
    jest.mocked(router.push).mockClear();
    await act(async () => fireEvent.press(screen.getByTestId(`variant-pill-${parent}`)));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId(`variant-row-${parent}`)).toBeTruthy();
    expect(screen.getByText('Personal · with Marsala')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId(`variant-row-${child}`)));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recipe/[id]', params: { id: child } });
    expect(screen.queryByTestId('variant-sheet')).toBeNull();
  });
});
