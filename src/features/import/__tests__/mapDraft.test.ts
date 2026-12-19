/** @jest-environment node */
import { readFileSync } from 'fs';
import { join } from 'path';

import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { listTerms } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { recipeInputSchema } from '@/features/recipes/schema';

import { parseDraft, type DraftRecipeInput } from '../draft';
import { jsonLdToDraft } from '../jsonLd';
import { mapDraft, sourceAttribution, type Catalog } from '../mapDraft';

let catalog: Catalog;

beforeAll(async () => {
  const db = await createTestDb();
  runSeed(db);
  catalog = {
    ingredients: listIngredients(db),
    terms: listTerms(db),
    places: listPlaces(db),
    themes: listThemes(db),
  };
});

function fromPage(name: string, url: string) {
  const html = readFileSync(join(__dirname, 'fixtures', name), 'utf8');
  const result = jsonLdToDraft(html, { url, questions: { quantityRange: (line) => line } });
  if (!result.ok) throw new Error(result.reason);
  return result.draft;
}

function draftOf(input: Partial<DraftRecipeInput>) {
  const result = parseDraft({
    title: { value: 'Test' },
    language: 'de',
    source: { kind: 'text' },
    steps: [{ text: 'Kochen.' }],
    ...input,
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}

describe('fitting a draft into the app', () => {
  it('maps the Chefkoch cake: ingredients, cuisine, course, source, timers', () => {
    const draft = fromPage(
      'chefkoch-apfelkuchen.html',
      'https://www.chefkoch.de/rezepte/406811130193846/Apfelkuchen-Grossmutters-Art.html',
    );
    const mapped = mapDraft(draft, catalog);
    expect(mapped.ingredients.map((row) => row.ingredientId)).toEqual([
      'apple',
      'margarine',
      'egg',
      'sugar',
      'vanilla_sugar',
      'flour_405',
      'baking_powder',
      null,
    ]);
    expect(mapped.recipe).toMatchObject({
      title: 'Apfelkuchen vom Blech - nach Omas Art',
      cuisine: 'cuisine.german',
      course: 'course.cake_pastry',
      servingsBase: 1,
      prepMin: 20,
      cookMin: 30,
      sourceAttribution:
        'Chefkoch, Alea1972: https://www.chefkoch.de/rezepte/406811130193846/Apfelkuchen-Grossmutters-Art.html',
      origins: [],
      themeIds: [],
    });
    expect(mapped.recipe.ingredients?.[0]).toMatchObject({
      rawText: 'große Äpfel',
      quantity: 3,
      unit: null,
      preparation: 'ca. 700 g',
    });
    expect(mapped.recipe.steps?.[2]).toMatchObject({
      temperatureC: 200,
      durationSec: 1800,
      timer: true,
    });
    // Only the line with no ingredient at all is asked about.
    expect(mapped.questions).toEqual([
      { kind: 'ingredient', index: 7, name: 'Fett für das Blech', candidates: [] },
    ]);
    // The form accepts the result as it is.
    expect(recipeInputSchema.safeParse(mapped.recipe).success).toBe(true);
  });

  it('maps the Italian and English pages and asks only about unclear lines', () => {
    const gz = mapDraft(
      fromPage('giallozafferano-carbonara.html', 'https://ricette.giallozafferano.it/x.html'),
      catalog,
    );
    expect(gz.ingredients.map((row) => row.ingredientId)).toEqual([
      'spaghetti',
      'guanciale',
      'egg_yolk',
      'pecorino_romano',
      'black_pepper',
    ]);
    expect(gz.recipe.course).toBe('course.first_course');
    expect(gz.questions).toEqual([]);

    const bbc = mapDraft(fromPage('bbcgoodfood-carbonara.html', 'https://x.org'), catalog);
    expect(bbc.recipe.course).toBe('course.main_course');
    expect(bbc.recipe.cuisine).toBe('cuisine.italian');
    const pecorino = bbc.questions.find(
      (question) => question.kind === 'ingredient' && question.name === 'pecorino cheese',
    );
    expect(pecorino).toMatchObject({ candidates: expect.arrayContaining(['pecorino_romano']) });
    expect(bbc.ingredients[2]).toMatchObject({ ingredientId: 'parmigiano', kind: 'exact' });

    const misya = mapDraft(fromPage('misya-tiramisu.html', 'https://x.org'), catalog);
    expect(misya.recipe.ingredients?.[5]).toMatchObject({
      rawText: 'tazzine di caffè',
      quantity: 12,
    });
    expect(misya.ingredients[5]?.ingredientId).toBe('espresso');
    expect(misya.unplaced.course).toBe('Cucina tipica italiana');
  });

  it('keeps words it cannot place as hints, never as new terms', () => {
    const mapped = mapDraft(fromPage('eatsmarter-carbonara.html', 'https://x.org'), catalog);
    expect(mapped.recipe.course).toBeNull();
    expect(mapped.unplaced).toEqual({ cuisine: null, course: 'Abendessen', tags: [] });
    const tagged = mapDraft(draftOf({ tags: ['Schnell', 'Pasta', 'Lieblingsrezept'] }), catalog);
    expect(tagged.recipe.tags).toEqual(['tag.quick', 'tag.pasta']);
    expect(tagged.unplaced.tags).toEqual(['Lieblingsrezept']);
  });

  it('turns reader uncertainties, unknown servings, origin and themes into questions', () => {
    const christmas = catalog.themes.find((theme) => theme.names.en === 'Christmas');
    const draft = draftOf({
      servings: { value: null, confidence: 'low' },
      ingredients: [
        { rawText: '2-3 EL Mehl', name: 'Mehl', quantity: 2, unit: 'tbsp', confidence: 'medium' },
      ],
      origin: { placeName: 'Sardegna', countryCode: 'IT' },
      themes: ['Natale', 'Ferragosto am Mond'],
      uncertainties: [
        {
          id: 'range-0',
          field: 'ingredients.0.quantity',
          question: '2 oder 3?',
          options: ['2', '3'],
        },
      ],
    });
    const mapped = mapDraft(draft, catalog);
    expect(mapped.recipe.servingsBase).toBe(4);
    expect(mapped.questions.map((question) => question.kind)).toEqual([
      'reader',
      'ingredient',
      'servings',
      'origin',
      'themes',
    ]);
    expect(mapped.questions[1]).toMatchObject({
      kind: 'ingredient',
      candidates: expect.arrayContaining(['flour_405']),
    });
    expect(mapped.questions[3]).toEqual({
      kind: 'origin',
      placeName: 'Sardegna',
      placeId: 'it.sardegna',
    });
    expect(mapped.questions[4]).toEqual({ kind: 'themes', themeIds: [christmas?.id] });
    // Suggestions are not in the recipe until the user says yes.
    expect(mapped.recipe.origins).toEqual([]);
    expect(mapped.recipe.themeIds).toEqual([]);
  });

  it('falls back to the country when the place is not in the atlas', () => {
    const mapped = mapDraft(
      draftOf({ origin: { placeName: 'Nonnas Dorf', countryCode: 'IT' } }),
      catalog,
    );
    const country = catalog.places.find(
      (place) => place.isoCode === 'IT' && place.level === 'country',
    );
    expect(mapped.questions).toContainEqual({
      kind: 'origin',
      placeName: 'Nonnas Dorf',
      placeId: country?.id,
    });
  });

  it('keeps a unit the app has no code for in the ingredient name', () => {
    const mapped = mapDraft(
      draftOf({
        ingredients: [
          { rawText: '1 Becher Sahne', name: 'Sahne', quantity: 1, unitText: 'Becher' },
        ],
      }),
      catalog,
    );
    expect(mapped.recipe.ingredients?.[0]).toMatchObject({
      rawText: 'Becher Sahne',
      quantity: 1,
      unit: null,
      ingredientId: 'cream',
    });
  });

  it('does not prefill the short description from a website (it is advertising copy)', () => {
    const web = mapDraft(
      draftOf({
        description: 'Schnelles Abendessen gefällig? Jetzt probieren!',
        source: { kind: 'url' },
      }),
      catalog,
    );
    expect(web.recipe.description).toBeNull();
    const ai = mapDraft(
      draftOf({ description: 'A creamy pasta.', source: { kind: 'text' } }),
      catalog,
    );
    expect(ai.recipe.description).toBe('A creamy pasta.');
  });

  it('writes the source credit', () => {
    expect(
      sourceAttribution({
        kind: 'url',
        url: 'https://x.org/r',
        name: 'GialloZafferano',
        author: 'GialloZafferano',
        license: null,
      }),
    ).toBe('GialloZafferano: https://x.org/r');
    expect(
      sourceAttribution({
        kind: 'photo_text',
        url: null,
        name: 'Omas Heft',
        author: null,
        license: null,
      }),
    ).toBe('Omas Heft');
  });
});
