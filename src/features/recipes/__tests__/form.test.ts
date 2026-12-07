import { fromFormValues, toFormValues, unsavedPhotoFiles, type RecipeFormValues } from '../form';
import { recipeInputSchema, type RecipeInput } from '../schema';

const recipe: RecipeInput = recipeInputSchema.parse({
  title: 'Lasagne',
  servingsBase: 6,
  tags: ['oven'],
  prepMin: 40,
  ingredients: [
    { rawText: 'Lasagne sheets', quantity: 250, unit: 'g', ingredientId: 'lasagne_sheets' },
    { rawText: 'Minced beef', quantity: 500, unit: 'g', groupLabel: 'Ragù' },
    { rawText: 'Passata', quantity: 0.5, unit: 'l', groupLabel: 'Ragù' },
    { rawText: 'Butter', quantity: 50, unit: 'g', groupLabel: 'Béchamel', optional: true },
  ],
  steps: [
    {
      id: 'step-1',
      text: 'Make the ragù.',
      durationSec: 5400,
      timer: true,
      photos: [
        {
          id: 'p1',
          path: 'photos/ragu.jpg',
          thumbPath: 'photos/thumbs/ragu.jpg',
          width: 4,
          height: 3,
        },
        { path: 'photos/new.jpg', width: 3, height: 4 },
      ],
    },
    { text: 'Bake.', temperatureC: 180, durationSec: 2700 },
  ],
  origins: [{ placeId: 'it-emr' }],
  themeIds: ['sunday'],
});

function valid(values: RecipeFormValues): RecipeInput {
  const result = fromFormValues(values);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.input;
}

describe('recipe form conversion', () => {
  it('round-trips a recipe in every language', () => {
    for (const language of ['de', 'en', 'it'] as const) {
      expect(valid(toFormValues(recipe, language))).toEqual(recipe);
    }
  });

  it('turns ingredient groups into header rows', () => {
    const rows = toFormValues(recipe, 'en').ingredients;
    expect(rows.map((row) => (row.kind === 'group' ? `# ${row.label}` : row.rawText))).toEqual([
      'Lasagne sheets',
      '# Ragù',
      'Minced beef',
      'Passata',
      '# Béchamel',
      'Butter',
    ]);
  });

  it('assigns the group of the header above after reordering', () => {
    const values = toFormValues(recipe, 'en');
    const [sheets, ...rest] = values.ingredients;
    if (!sheets) throw new Error('missing');
    const input = valid({ ...values, ingredients: [...rest, sheets] });
    expect(input.ingredients.at(-1)).toMatchObject({
      rawText: 'Lasagne sheets',
      groupLabel: 'Béchamel',
    });
  });

  it('shows step times in minutes and parses decimal commas', () => {
    const values = toFormValues(recipe, 'de');
    expect(values.steps[0]?.minutes).toBe('90');
    expect(values.ingredients[3]).toMatchObject({ quantity: '0,5' });
    const steps = values.steps.map((step, i) => (i === 0 ? { ...step, minutes: '1,5' } : step));
    expect(valid({ ...values, steps }).steps[0]?.durationSec).toBe(90);
  });

  it('starts with sensible defaults for a new recipe', () => {
    const empty = toFormValues(null, 'en');
    expect(empty.servings).toBe('4');
    expect(fromFormValues({ ...empty, title: 'Toast' })).toMatchObject({
      ok: true,
      input: { title: 'Toast', servingsBase: 4, ingredients: [], steps: [] },
    });
  });

  it('reports field errors as i18n keys', () => {
    const empty = toFormValues(null, 'en');
    expect(fromFormValues(empty)).toEqual({ ok: false, errors: { title: 'validation.required' } });
    expect(fromFormValues({ ...empty, title: 'x', servings: '' })).toEqual({
      ok: false,
      errors: { servings: 'validation.required' },
    });
    expect(fromFormValues({ ...empty, title: 'x', servings: '0' })).toEqual({
      ok: false,
      errors: { servings: 'validation.positive' },
    });
    expect(fromFormValues({ ...empty, title: 'x', prepMin: 'ten', cookMin: '1,5' })).toEqual({
      ok: false,
      errors: { prepMin: 'validation.invalidNumber', cookMin: 'validation.wholeNumber' },
    });
  });
});

describe('unsaved step photo files', () => {
  const saved = valid(toFormValues(recipe, 'en'));

  it('deletes everything stored when nothing was saved', () => {
    expect(unsavedPhotoFiles(['photos/a.jpg', 'photos/a.jpg', 'photos/b.jpg'], null)).toEqual([
      'photos/a.jpg',
      'photos/b.jpg',
    ]);
  });

  it('keeps files the saved recipe uses', () => {
    expect(unsavedPhotoFiles(['photos/new.jpg', 'photos/dropped.jpg'], saved)).toEqual([
      'photos/dropped.jpg',
    ]);
  });
});
