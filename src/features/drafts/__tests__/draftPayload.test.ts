import {
  emptyIngredient,
  emptyStep,
  toFormValues,
  type RecipeFormValues,
} from '@/features/recipes/form';

import {
  formChanged,
  readPayload,
  resumeForm,
  writePayload,
  type DraftPayload,
  type FormWork,
} from '../draftPayload';

const values = (patch: Partial<RecipeFormValues> = {}): RecipeFormValues => ({
  ...toFormValues(null, 'de'),
  title: 'Risotto',
  ingredients: [{ ...emptyIngredient(), rawText: 'Reis', quantity: '300', unit: 'g' }],
  steps: [{ ...emptyStep(), id: 's1', text: 'Kochen' }],
  tags: ['quick'],
  ...patch,
});
const work = (now: RecipeFormValues, base = values()): FormWork => ({
  values: now,
  base,
  suggested: {},
});
const payload = (patch: Partial<DraftPayload>): DraftPayload => ({ files: [], ...patch });
const through = (item: DraftPayload) => readPayload(writePayload(item));

describe('a draft of the form', () => {
  it('comes back as it was typed', () => {
    const form = work(
      values({
        title: 'Risotto alla milanese',
        ingredients: [
          { key: 'g', kind: 'group', label: 'Brühe' },
          { ...emptyIngredient(), rawText: 'Zwiebel', quantity: '½', preparation: 'fein' },
        ],
        origins: [{ placeId: 'milano', role: 'primary' }],
        appliances: [{ termId: 'pan', optional: true, alternatives: [] }],
      }),
    );
    form.suggested = { title: 'ai' };
    expect(through(payload({ form, files: ['photos/a.jpg'] }))).toEqual({
      form,
      files: ['photos/a.jpg'],
    });
  });

  it('is nothing to keep while nothing changed, whatever the keys of the rows', () => {
    const base = values();
    const same = values();
    expect(base.ingredients[0]?.key).not.toBe(same.ingredients[0]?.key);
    expect(formChanged(base, same)).toBe(false);
    expect(formChanged(base, values({ title: 'x' }))).toBe(true);
  });

  it('takes a field nobody touched from the recipe as it is now', () => {
    const kept = work(values({ title: 'Neuer Name' }));
    const now = values({ notes: 'inzwischen dazu', tags: ['quick', 'baked'] });
    const resumed = resumeForm(kept, now);
    expect(resumed.title).toBe('Neuer Name');
    expect(resumed.notes).toBe('inzwischen dazu');
    expect(resumed.tags).toEqual(['quick', 'baked']);
  });
});

describe('a draft of an older or newer app', () => {
  const stored = (form: unknown) => readPayload(JSON.stringify({ form }));

  it('keeps every field it can read', () => {
    const kept = stored({
      values: {
        title: 'Alt',
        tags: 'not a list',
        difficulty: 'impossible',
        somethingNew: 1,
        ingredients: [
          { kind: 'ingredient', rawText: 'Mehl', quantity: '200', unit: 'bucket' },
          { kind: 'song' },
          'nonsense',
        ],
        steps: [{ text: 'Rühren' }],
      },
    });
    const resumed = kept.form && resumeForm(kept.form, values());
    expect(resumed?.title).toBe('Alt');
    // Unreadable or missing: the value of the recipe.
    expect(resumed?.tags).toEqual(['quick']);
    expect(resumed?.difficulty).toBeNull();
    expect(resumed?.servings).toBe('4');
    expect(resumed?.ingredients).toHaveLength(1);
    expect(resumed?.ingredients[0]).toMatchObject({
      rawText: 'Mehl',
      quantity: '200',
      unit: null,
      scalingRule: 'linear',
    });
    expect(resumed?.ingredients[0]?.key).toBeTruthy();
    expect(resumed?.steps[0]).toMatchObject({ text: 'Rühren', photos: [], timer: false });
  });

  it.each(['', 'no json', '[]', 'null', '{"form":7,"source":"x","files":3}'])(
    'is empty and never an error for %j',
    (text) => {
      expect(readPayload(text)).toEqual({ files: [] });
    },
  );
});

it('keeps what an import needs to go on', () => {
  const source = {
    name: 'Carbonara',
    spoken: 'Zwei Eier',
    pages: [{ path: 'photos/p.jpg', thumbPath: null, width: 10, height: 20 }],
    keepScans: false,
    useCover: true,
    useStepPhotos: false,
    translated: false,
    recipe: null,
    aiFields: ['tags' as const],
    link: '',
    questions: 0,
  };
  const target = { target: 'variant', of: 'r1', variantType: 'personal', summary: '' };
  expect(through(payload({ source, target }))).toEqual({ files: [], source, target });
});

it('drops a recipe of an import it cannot read, and keeps the rest', () => {
  const read = readPayload(JSON.stringify({ source: { spoken: 'Zwei Eier', recipe: { x: 1 } } }));
  expect(read.source?.spoken).toBe('Zwei Eier');
  expect(read.source?.recipe).toBeNull();
});

it('keeps the words of a translation', () => {
  const translation = { texts: { Reis: 'riso' }, fromAi: false, usedAi: true };
  expect(through(payload({ translation }))).toEqual({ files: [], translation });
});
