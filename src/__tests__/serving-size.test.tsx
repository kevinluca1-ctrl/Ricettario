import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import { snapshot, restoreSnapshot } from '@/db/backup/backup';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import {
  createRecipe,
  getRecipe,
  toRecipeInput,
  type RecipeDetail,
} from '@/db/repositories/recipes';
import { createVariant } from '@/db/repositories/variants';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { buildRecipeExport, type ExportOptions } from '@/features/export/buildExport';
import { exportLabels, exportRecipeWords } from '@/features/export/labels';
import { recipeToText } from '@/features/export/recipeText';
import { recipeToHtml } from '@/features/export/recipeHtml';
import { composedSchema } from '@/features/import/ai/compose';
import { dictatedRecipeSchema } from '@/features/import/ai/dictateRecipe';
import { recipePieces, dictatedDraft } from '@/features/dictation/recipePieces';
import { composedToDraft } from '@/features/import/composed';
import { draftRecipeSchema } from '@/features/import/draft';
import { jsonLdToDraft } from '@/features/import/jsonLd';
import { mapDraft } from '@/features/import/mapDraft';
import { translatableTexts } from '@/features/import/translateValues';
import { NutritionPanel } from '@/features/nutrition/NutritionPanel';
import { RecipeHeader } from '@/features/recipes/components/RecipeHeader';
import { ServingsStepper } from '@/features/recipes/components/ServingsStepper';
import { emptyFields } from '@/features/recipes/fillWithAi';
import { fromFormValues, toFormValues } from '@/features/recipes/form';
import { recipeTexts, translateDetail } from '@/features/translation/recipeTexts';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const MACAROONS = {
  title: 'Kokosmakronen',
  servingsBase: 10,
  servingSize: 'ca. 4 Kekse',
  ingredients: [{ rawText: 'Zucker', ingredientId: 'sugar', quantity: 200, unit: 'g' as const }],
  steps: [{ text: 'Backen.' }],
};

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});
const macaroons = (): RecipeDetail =>
  getRecipe(db, createRecipe(db, MACAROONS, { languageOriginal: 'de' }))!;

async function show(children: ReactNode) {
  await initI18n('de');
  await render(
    <LanguageProvider initialPreference="de" initialLanguage="de">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>{children}</StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('how much one serving is', () => {
  it('is kept in the recipe, its variants and a backup, and stays empty when not given', async () => {
    const detail = macaroons();
    expect(detail.recipe.servingSize).toBe('ca. 4 Kekse');
    expect(toRecipeInput(detail).servingSize).toBe('ca. 4 Kekse');
    const variant = createVariant(db, detail.recipe.id, {
      variantType: 'personal',
      title: 'Mit Schoko',
      variantSummary: null,
    });
    expect(getRecipe(db, variant)?.recipe.servingSize).toBe('ca. 4 Kekse');

    const other = await createTestDb();
    runSeed(other);
    restoreSnapshot(other, snapshot(db));
    expect(getRecipe(other, detail.recipe.id)?.recipe.servingSize).toBe('ca. 4 Kekse');

    const without = createRecipe(db, { title: 'Suppe', ingredients: [], steps: [] });
    expect(getRecipe(db, without)?.recipe.servingSize).toBeNull();
  });

  it('goes through the form, and an empty field says nothing', () => {
    const values = toFormValues(toRecipeInput(macaroons()), 'de');
    expect(values.servingSize).toBe('ca. 4 Kekse');
    const read = (servingSize: string) => {
      const result = fromFormValues({ ...values, servingSize });
      return result.ok ? result.input.servingSize : 'not valid';
    };
    expect(read('  3 Stück ')).toBe('3 Stück');
    expect(read(' ')).toBeNull();
    // Leaving it out is fine: the AI is not asked to fill a form because of it.
    expect(emptyFields({ ...values, servingSize: '' })).not.toContain('servingSize');
  });

  it('stands beside the servings, and only there: the facts above do not say it a second time', async () => {
    const { recipe } = macaroons();
    await show(<RecipeHeader recipe={recipe} />);
    expect(screen.queryByText('1 Portion = ca. 4 Kekse')).toBeNull();
    await show(
      <ServingsStepper base={10} value={12} size={recipe.servingSize} onChange={() => {}} />,
    );
    // More servings, but each one is as big as before.
    expect(screen.getByText('1 Portion = ca. 4 Kekse')).toBeTruthy();
    await show(<ServingsStepper base={10} value={12} size={null} onChange={() => {}} />);
    expect(screen.queryByText(/1 Portion =/)).toBeNull();
  });

  it('explains the nutrition of one portion, not that of the whole recipe', async () => {
    const pasta = {
      rawText: 'Zucker',
      quantity: 200,
      unit: 'g',
      optional: false,
      ingredient: { densityGPerMl: null, avgUnitWeightG: null, defaultUnit: 'g' },
      nutrition: {
        kcal: 400,
        proteinG: 0,
        fatG: 0,
        satFatG: 0,
        carbsG: 100,
        sugarG: 100,
        fiberG: 0,
        saltG: 0,
      },
    } as const;
    await show(
      <NutritionPanel inputs={[pasta]} baseServings={10} servings={10} servingSize="ca. 4 Kekse" />,
    );
    expect(screen.getByTestId('nutrition-kcal')).toHaveTextContent('80');
    expect(screen.getByText('1 Portion = ca. 4 Kekse')).toBeTruthy();
  });

  it('is part of a shared recipe, in the language of the export', () => {
    const detail = macaroons();
    const options: ExportOptions = {
      ...exportRecipeWords('en'),
      language: 'en',
      unitSystem: 'metric',
      servings: 20,
      macros: false,
      origin: false,
      alsoKnownAs: false,
      nutritionInputs: [],
      originName: null,
      alsoKnownAsNames: [],
      diets: [],
    };
    const shared = buildRecipeExport(
      translateDetail(detail, { 'ca. 4 Kekse': 'about 4 cookies' }),
      options,
    );
    const labels = exportLabels('en', detail.recipe);
    expect(recipeToText(shared, labels)).toContain('20 servings (1 serving = about 4 cookies)');
    expect(recipeToHtml(shared, labels)).toContain('20 servings (1 serving = about 4 cookies)');
    expect(recipeToText({ ...shared, servingSize: null }, labels)).toContain('_20 servings_');
  });

  it('is a text to translate, in a recipe and in an import', () => {
    const detail = macaroons();
    expect(recipeTexts(detail)).toContainEqual({ text: 'ca. 4 Kekse', kind: 'servingSize' });
    const { texts } = translatableTexts(toFormValues(toRecipeInput(detail), 'de'));
    expect(texts).toContain('ca. 4 Kekse');
  });
});

describe('the serving size of an import', () => {
  const page = (extra: object) =>
    `<script type="application/ld+json">${JSON.stringify({
      '@type': 'Recipe',
      name: 'Macaroons',
      recipeIngredient: ['200 g sugar'],
      recipeInstructions: 'Bake.',
      ...extra,
    })}</script>`;
  const read = (extra: object) => {
    const result = jsonLdToDraft(page(extra), {
      url: 'https://example.com/r',
      questions: { quantityRange: (line) => `${line}?` },
    });
    if (!result.ok) throw new Error('no recipe read');
    return result.draft;
  };

  it('is read from a page that names it, unless it only counts one serving', () => {
    const size = (servingSize: unknown) => read({ nutrition: { servingSize } }).servingSize;
    expect(size('4 cookies')).toBe('4 cookies');
    expect(size('1 serving')).toBeNull();
    expect(size('1')).toBeNull();
    // Nutrition per 100 g is no serving.
    expect(size('100 g')).toBeNull();
    expect(size(undefined)).toBeNull();
    expect(read({}).servingSize).toBeNull();
  });

  it('comes from the AI when it knows one, and an older answer without it still works', () => {
    const answer = {
      ingredientGroups: [{ label: null, items: [{ name: 'sugar', quantity: 200, unit: 'g' }] }],
      steps: [{ text: 'Bake.' }],
    };
    const draftOf = (composed: object) =>
      composedToDraft(composedSchema.parse(composed), {
        title: 'Macaroons',
        servings: 10,
        language: 'en',
        sourceName: 'AI draft',
      });
    expect(draftOf({ ...answer, servingSize: 'about 4 cookies' }).servingSize).toBe(
      'about 4 cookies',
    );
    expect(draftOf(answer).servingSize).toBeNull();

    const draft = draftRecipeSchema.parse({
      title: { value: 'Macaroons', confidence: 'high' },
      language: 'en',
      servingSize: 'about 4 cookies',
      steps: [{ text: 'Bake.' }],
      source: { kind: 'ai', name: null },
    });
    const catalog = { ingredients: [], terms: [], places: [] };
    expect(mapDraft(draft, catalog as never).recipe.servingSize).toBe('about 4 cookies');
  });

  it('is taken from a dictated recipe when it was said', () => {
    const transcript =
      'Kokosmakronen für zehn Portionen, eine Portion sind vier Kekse, 200 g Zucker.';
    const told = dictatedRecipeSchema.parse({
      title: 'Kokosmakronen',
      servings: 10,
      servingSize: '4 Kekse',
      heard: { title: 'Kokosmakronen', servingSize: 'eine Portion sind vier Kekse' },
      ingredientGroups: [{ label: null, items: [{ name: 'Zucker', heard: '200 g Zucker' }] }],
      steps: [{ text: 'Backen.' }],
    });
    const pieces = recipePieces(told, transcript);
    expect(pieces).toContainEqual(expect.objectContaining({ key: 'servingSize', said: true }));
    const draft = dictatedDraft(told, pieces, new Set(), { language: 'de', sourceName: 'Diktat' });
    expect(draft.servingSize).toBe('4 Kekse');
  });
});
