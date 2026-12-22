/** @jest-environment node */
import { dictatedRecipeSchema, dictateRecipe } from '@/features/import/ai/dictateRecipe';
import { dictatedStockSchema, dictateStock } from '@/features/import/ai/dictateStock';
import { handleMode } from '@/features/import/ai/modes';
import { usageModeOf } from '@/features/import/ai/quota';
import type { PlaceLike } from '@/features/pantry/homes';

import { dictatedDraft, recipePieces, spokenStep } from '../recipePieces';
import { dictatedRows } from '../stockRows';

const answer = (value: unknown) => async () => JSON.stringify(value);

describe('dictated stock', () => {
  const transcript =
    'Im Kühlschrank haben wir zwei Liter Milch bis 15. März und eine Packung Butter. ' +
    'Im Gefrierschrank im Keller drei Packungen Erbsen à 400 g und Pizza, ' +
    'im Regal in der Garage fünf Dosen Tomaten, die laufen in zwei Monaten ab.';
  const place = (id: string, kind: PlaceLike['kind'], spot: string | null = null): PlaceLike => ({
    id,
    homeId: 'home-1',
    kind,
    name: null,
    spot,
  });
  const places = [place('p1', 'fridge'), place('p2', 'freezer'), place('p3', 'freezer', 'Keller')];
  const spoken = dictatedStockSchema.parse({
    items: [
      {
        name: 'Milch',
        heard: 'zwei Liter Milch',
        quantity: 2,
        unit: 'l',
        place: 'p1',
        date: { type: 'calendar', day: 15, month: 3 },
        heardDate: 'bis 15. März',
      },
      { name: 'Butter', heard: 'eine Packung Butter', count: 1, quantity: 250, unit: 'g' },
      {
        name: 'Erbsen',
        heard: 'drei Packungen Erbsen à 400 g',
        count: 3,
        quantity: 400,
        unit: 'g',
        newPlace: { kind: 'freezer', spot: 'Keller' },
      },
      { name: 'Pizza', heard: 'Pizza', date: { type: 'relative', amount: 1, unit: 'month' } },
      {
        name: 'Tomaten',
        heard: 'fünf Dosen Tomaten',
        count: 5,
        unit: 'can',
        newPlace: { kind: 'pantry', spot: 'Garage' },
        date: { type: 'relative', amount: 2, unit: 'month' },
        heardDate: 'in zwei Monaten',
      },
      { name: 'Kaviar', heard: 'ein Glas Kaviar', count: 1, unit: 'pc' },
    ],
  });
  const rows = (stock: Parameters<typeof dictatedRows>[1]['stock'] = []) =>
    dictatedRows(spoken, {
      transcript,
      places,
      keyOf: (row) => row.id,
      resolve: (name) => (name === 'Milch' ? 'milk' : null),
      usualPlace: () => 'pantry',
      stock,
      today: new Date(2026, 11, 22),
      householdOn: false,
    });

  it('sorts amounts, dates and places, and carries a place on', () => {
    expect(rows().map((r) => [r.name, r.quantity, r.unit, r.expiresOn, r.placeId])).toEqual([
      ['Milch', 2, 'l', '2027-03-15', 'p1'],
      ['Butter', 1, 'pc', null, 'p1'],
      ['Erbsen', 1200, 'g', null, 'p3'],
      ['Pizza', null, null, null, 'p3'],
      ['Tomaten', 5, 'can', '2027-02-22', null],
      ['Kaviar', null, null, null, null],
    ]);
    expect(rows()[4]?.newPlace).toEqual({ kind: 'pantry', spot: 'Garage' });
  });

  it('what was never said is not ticked', () => {
    expect(rows().map((r) => r.include)).toEqual([true, true, true, true, true, false]);
  });

  it('without a named place the usual one is filled in and marked', () => {
    const [row] = dictatedRows(dictatedStockSchema.parse({ items: [{ name: 'Pizza' }] }), {
      transcript,
      places,
      keyOf: (p) => p.id,
      resolve: () => null,
      usualPlace: () => 'freezer',
      stock: [],
      today: new Date(2026, 11, 22),
      householdOn: false,
    });
    expect(row).toMatchObject({ placeMissing: true, location: 'freezer', placeId: null });
  });

  it('corrects what is already noted in the same place, not the same food elsewhere', () => {
    const milk = { kind: 'food', ingredientId: 'milk', name: 'Milch', expiresOn: null };
    expect(
      rows([
        { ...milk, id: 'other', placeId: 'p2' },
        { ...milk, id: 'here', placeId: 'p1' },
      ])[0]?.existingId,
    ).toBe('here');
    expect(
      rows([{ ...milk, id: 'batch', placeId: 'p1', expiresOn: '2027-01-01' }])[0]?.existingId,
    ).toBeNull();
  });

  it('the function mode answers and refuses', async () => {
    const body = { mode: 'dictate_stock', transcript, places: [{ key: 'p1', name: 'Fridge' }] };
    expect((await handleMode(body, answer(spoken)))?.status).toBe(200);
    expect(await handleMode(body, answer({ nothingSeen: true }))).toEqual({
      status: 422,
      body: { error: 'nothing_seen' },
    });
    expect((await handleMode({ mode: 'dictate_stock' }, answer(spoken)))?.status).toBe(400);
    expect(usageModeOf(body)).toBe('dictate_stock');
  });

  it('tells the model to calculate nothing and to carry places on', async () => {
    let system = '';
    await dictateStock(
      { transcript, places: [{ key: 'p1', name: 'Kühlschrank' }], uiLanguage: 'de' },
      async (prompt) => {
        system = prompt;
        return JSON.stringify(spoken);
      },
    );
    expect(system).toContain('Do not calculate');
    expect(system).toContain('p1 = Kühlschrank');
    expect(system).toContain('spot "Keller"');
  });
});

describe('dictated recipe', () => {
  const transcript =
    'Omas Kartoffelsuppe für vier Personen. Man nimmt ein Kilo Kartoffeln und Zwiebeln. ' +
    'Die Zwiebeln anschwitzen, dann die Kartoffeln zwanzig Minuten kochen und pürieren.';
  const recipe = dictatedRecipeSchema.parse({
    title: 'Omas Kartoffelsuppe',
    description: 'Eine cremige Suppe.',
    servings: 4,
    prepMin: 15,
    difficulty: 'easy',
    tags: ['Winter'],
    heard: { title: 'Omas Kartoffelsuppe', servings: 'für vier Personen', prepMin: 'schnell' },
    ingredientGroups: [
      {
        label: 'Für die Suppe',
        items: [
          {
            name: 'Kartoffeln',
            quantity: 1000,
            unit: 'g',
            preparation: 'geschält',
            heard: 'Kartoffeln',
            heardAmount: 'ein Kilo Kartoffeln',
          },
          { name: 'Zwiebeln', quantity: 2, unit: 'pc', heard: 'Zwiebeln' },
          { name: 'Gemüsebrühe', quantity: 1, unit: 'l' },
        ],
      },
    ],
    steps: [
      { text: 'Die Zwiebeln anschwitzen.', durationMin: 5, heard: 'Die Zwiebeln anschwitzen' },
      { text: 'Mit Brühe ablöschen.' },
      {
        text: 'Kartoffeln bei 90 °C 20 Minuten kochen.',
        durationMin: 20,
        heard: 'die Kartoffeln zwanzig Minuten kochen',
      },
    ],
  });
  const pieces = recipePieces(recipe, transcript);
  const added = pieces.filter((piece) => !piece.said).map((piece) => piece.key);
  const draft = (taken: string[]) =>
    dictatedDraft(recipe, pieces, new Set(taken), { language: 'de', sourceName: 'Diktiert' });

  it('marks everything that was not said, down to single amounts and times', () => {
    expect(added).toEqual([
      'description',
      'prepMin',
      'difficulty',
      'tag:0',
      'group:0',
      'item:0:0:preparation',
      'item:0:1:amount',
      'item:0:2',
      'step:0:duration',
      'step:1',
      'step:2:wording',
    ]);
  });

  it('leaves the additions out until they are taken', () => {
    const bare = draft([]);
    expect(bare).toMatchObject({ description: null, prepMin: null, difficulty: null, tags: [] });
    expect(bare.servings.value).toBe(4);
    expect(bare.ingredients.map((row) => [row.name, row.quantity, row.preparation])).toEqual([
      ['Kartoffeln', 1000, null],
      ['Zwiebeln', null, null],
    ]);
    expect(bare.steps.map((step) => [step.text, step.durationMin])).toEqual([
      ['Die Zwiebeln anschwitzen.', null],
      ['Die Kartoffeln zwanzig Minuten kochen.', 20],
    ]);
  });

  it('takes exactly what was approved', () => {
    const some = draft(['item:0:2', 'step:1']);
    expect(some.ingredients.map((row) => row.name)).toContain('Gemüsebrühe');
    expect(some.steps).toHaveLength(3);
    expect(some.description).toBeNull();
    const all = draft(added);
    expect(all.ingredients[0]).toMatchObject({
      groupLabel: 'Für die Suppe',
      preparation: 'geschält',
    });
    expect(all.steps[2]?.text).toBe('Kartoffeln bei 90 °C 20 Minuten kochen.');
  });

  it('a claimed quote that is not in the speech does not count', () => {
    const lying = { ...recipe, heard: { ...recipe.heard, description: 'eine cremige Suppe' } };
    const piece = recipePieces(lying, transcript).find((p) => p.key === 'description');
    expect(piece).toMatchObject({ said: false, heard: null });
    expect(spokenStep(recipe.steps[2]!)).toBe('Die Kartoffeln zwanzig Minuten kochen.');
  });

  it('the function mode answers, refuses, and forbids changing what was said', async () => {
    const body = { mode: 'dictate_recipe', transcript, uiLanguage: 'de' };
    expect((await handleMode(body, answer(recipe)))?.status).toBe(200);
    expect(await handleMode(body, answer({ notARecipe: true }))).toEqual({
      status: 422,
      body: { error: 'not_a_recipe' },
    });
    let system = '';
    const catalog = { themes: [], tags: ['Winter'], cuisines: [], courses: [], appliances: [] };
    await dictateRecipe({ transcript, uiLanguage: 'de', catalog }, async (prompt) => {
      system = prompt;
      return JSON.stringify(recipe);
    });
    expect(system).toContain('Never change what was said');
    expect(system).toContain('Tags: Winter');
    expect(system).toContain('in German');
  });
});
