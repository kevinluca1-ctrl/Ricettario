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
      // "große" is an adjective: the line keeps the ingredient, the preparation the rest.
      rawText: 'Äpfel',
      quantity: 3,
      unit: null,
      preparation: 'groß, ca. 700 g',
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
    // "pecorino cheese" in a carbonara: Romano, Sardo as the alternative, nothing to ask.
    const pecorino = bbc.recipe.ingredients?.find((row) => /pecorino/i.test(row.rawText));
    expect(pecorino).toMatchObject({
      ingredientId: 'pecorino_romano',
      alternatives: [{ ingredientId: 'pecorino_sardo' }],
    });
    expect(
      bbc.questions.some(
        (question) => question.kind === 'ingredient' && /pecorino/.test(question.name),
      ),
    ).toBe(false);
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

  it('places a course by the name without its bracket note (found on the phone: empty course)', () => {
    for (const [word, id] of [
      ['First course', 'course.first_course'],
      ['first course', 'course.first_course'],
      ['Pasta course', 'course.first_course'],
      ['Primo piatto', 'course.first_course'],
      ['Erster Gang', 'course.first_course'],
      ['Main course', 'course.main_course'],
      ['Starter', 'course.starter'],
      ['Side dish', 'course.side_dish'],
      ['One-dish meal', 'course.one_dish_meal'],
    ] as const) {
      expect(mapDraft(draftOf({ course: word }), catalog).recipe.course).toBe(id);
    }
    expect(mapDraft(draftOf({ course: 'Pork' }), catalog).recipe.course).toBeNull();
  });

  it('turns reader uncertainties, and unknown servings into questions, origin and themes into suggestions', () => {
    const christmas = catalog.themes.find((theme) => theme.names.en === 'Christmas');
    const draft = draftOf({
      servings: { value: null, confidence: 'low' },
      ingredients: [
        { rawText: '2-3 EL Mehl Type 1050', name: 'Mehl Type 1050', quantity: 2, unit: 'tbsp' },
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
    ]);
    expect(mapped.questions[1]).toMatchObject({
      kind: 'ingredient',
      candidates: expect.arrayContaining(['flour_405']),
    });
    expect(mapped.suggested).toEqual({ placeId: 'it.sardegna', themeIds: [christmas?.id] });
    expect(mapped.recipe.origins).toEqual([{ placeId: 'it.sardegna', role: 'primary' }]);
    expect(mapped.recipe.themeIds).toEqual([christmas?.id]);
  });

  it('falls back to the country when the place is not in the atlas', () => {
    const mapped = mapDraft(
      draftOf({ origin: { placeName: 'Nonnas Dorf', countryCode: 'IT' } }),
      catalog,
    );
    const country = catalog.places.find(
      (place) => place.isoCode === 'IT' && place.level === 'country',
    );
    expect(mapped.suggested.placeId).toBe(country?.id);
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

describe('ingredient names: closest library ingredient, adjectives to the preparation', () => {
  const line = (name: string, extra: Record<string, unknown> = {}) => ({
    rawText: name,
    name,
    quantity: 100,
    unit: 'g' as const,
    ...extra,
  });
  const one = (name: string, input: Partial<DraftRecipeInput> = {}, extra = {}) => {
    const mapped = mapDraft(draftOf({ ingredients: [line(name, extra)], ...input }), catalog);
    return {
      row: mapped.recipe.ingredients?.[0],
      // Only a question with candidates is shown (questionsToAsk).
      asked: mapped.questions.some(
        (question) => question.kind === 'ingredient' && question.candidates.length > 0,
      ),
    };
  };

  it('links "durchwachsener Speck" to bacon and moves the adjective to the preparation', () => {
    const { row, asked } = one('durchwachsener Speck');
    expect(row).toMatchObject({
      ingredientId: 'bacon',
      rawText: 'Speck',
      preparation: 'durchwachsen',
    });
    expect(asked).toBe(false);
  });

  // "juice" became "juic": the rule for German adjectives also cut words of other languages.
  it.each([
    ['lemon juice', 'en', 'juice'],
    ['whole lemon', 'en', 'whole'],
    ['large onion', 'en', 'large'],
    ['cipolle tritate', 'it', 'tritate'],
    ['cipolle grandi intere', 'it', 'grandi, intere'],
    ['lemon powder', 'other', 'powder'],
  ] as const)('keeps every letter of what follows the comma: %s', (name, language, preparation) => {
    expect(one(name, { language }).row?.preparation).toBe(preparation);
  });

  it.each([
    ['gehackte Zwiebel', 'gehackt'],
    ['große Zwiebel', 'groß'],
    ['fein geriebener Zitrone', 'fein, gerieben'],
    ['Zitrone wahlweise', 'wahlweise'],
    ['Zwiebel sauber', 'sauber'],
    ['dunkler Zwiebel', 'dunkler'],
    ['Zwiebel geschnitten', 'geschnitten'],
    ['Zwiebel in dünne Scheiben geschnitten', 'in, dünn, scheiben, geschnitten'],
  ])('trims only the ending of a German adjective: %s', (name, preparation) => {
    expect(one(name, { language: 'de' }).row?.preparation).toBe(preparation);
  });

  it('does the same in English and keeps what the source already said', () => {
    const { row } = one('streaky bacon', { language: 'en' }, { preparation: 'diced' });
    expect(row).toMatchObject({
      ingredientId: 'bacon',
      rawText: 'bacon',
      preparation: 'streaky, diced',
    });
  });

  it('turns size and freshness words into preparation instead of dropping them', () => {
    const { row } = one('frische große Eier');
    expect(row).toMatchObject({ ingredientId: 'egg', preparation: 'frisch, groß' });
  });

  it('keeps an unplaced line as written and offers nothing invented', () => {
    const { row, asked } = one('Drachenfrucht Püree');
    expect(row).toMatchObject({
      ingredientId: null,
      rawText: 'Drachenfrucht Püree',
      alternatives: [],
    });
    expect(asked).toBe(false);
  });

  it('still asks when several unrelated ingredients fit', () => {
    const { asked, row } = one('Mehl Type 1050');
    expect(row?.ingredientId).toBeNull();
    expect(asked).toBe(true);
  });

  it('takes "Mehl" for plain flour without a question, as it is written', () => {
    const { asked, row } = one('Mehl');
    expect(row).toMatchObject({ ingredientId: 'flour_405', rawText: 'Mehl' });
    expect(asked).toBe(false);
  });

  describe('Pecorino without a variant', () => {
    const pecorino = (title: string, input: Partial<DraftRecipeInput> = {}) => {
      const { row, asked } = one('Pecorino', { title: { value: title }, language: 'it', ...input });
      return {
        id: row?.ingredientId,
        alternatives: row?.alternatives?.map((alt) => alt.ingredientId),
        asked,
      };
    };

    it('takes Romano for a Roman dish, with Sardo as the alternative', () => {
      expect(pecorino('Cacio e pepe')).toEqual({
        id: 'pecorino_romano',
        alternatives: ['pecorino_sardo'],
        asked: false,
      });
      expect(pecorino('Pasta', { origin: { placeName: 'Roma', countryCode: 'IT' } }).id).toBe(
        'pecorino_romano',
      );
    });

    it('takes Sardo for a Sardinian dish, with Romano as the alternative', () => {
      expect(pecorino('Culurgiones')).toEqual({
        id: 'pecorino_sardo',
        alternatives: ['pecorino_romano'],
        asked: false,
      });
    });

    it('offers Romano or Sardo when nothing points anywhere', () => {
      expect(pecorino('Pasta mit Käse')).toEqual({
        id: 'pecorino_romano',
        alternatives: ['pecorino_sardo'],
        asked: false,
      });
    });

    it('lets the alternative show in the line with its name in the recipe language', () => {
      const { row } = one('Pecorino', { title: { value: 'Cacio e pepe' }, language: 'it' });
      expect(row?.alternatives).toEqual([
        { ingredientId: 'pecorino_sardo', rawText: 'Pecorino Sardo' },
      ]);
    });

    it('keeps an explicit variant', () => {
      expect(pecorino('Cacio e pepe').id).toBe('pecorino_romano');
      const { row } = one('Pecorino Sardo', { title: { value: 'Cacio e pepe' }, language: 'it' });
      expect(row).toMatchObject({ ingredientId: 'pecorino_sardo', alternatives: [] });
    });
  });
});
