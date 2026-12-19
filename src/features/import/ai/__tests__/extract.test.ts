import { extractRecipe, jsonFromAnswer, systemPrompt, type CallModel } from '../extract';

// A saved model answer for a page without recipe data (the shape the prompt asks for).
const GOOD = {
  title: { value: 'Pancakes', confidence: 'high' },
  description: null,
  language: 'en',
  servings: { value: 4, confidence: 'medium' },
  yieldNote: null,
  prepMin: 10,
  cookMin: 15,
  restMin: null,
  difficulty: 'easy',
  cuisine: 'American',
  course: 'Breakfast',
  tags: [],
  ingredients: [
    {
      rawText: '200 g flour',
      name: 'flour',
      quantity: 200,
      unit: 'g',
      unitText: null,
      preparation: null,
      groupLabel: null,
      optional: false,
      confidence: 'high',
    },
    {
      rawText: '1 cup of milk',
      name: 'milk',
      quantity: 1,
      unit: 'cup',
      unitText: null,
      preparation: null,
      groupLabel: null,
      optional: false,
      confidence: 'low',
    },
  ],
  steps: [{ text: 'Mix and fry.', durationMin: null, temperatureC: null, confidence: 'high' }],
  notes: null,
  localDishName: null,
  origin: null,
  themes: [],
  source: { name: 'Example Kitchen', author: null },
  uncertainties: [
    { id: 'u1', field: 'ingredients.1.unit', question: 'Which cup?', options: [], suggested: null },
  ],
};

const input = {
  text: 'Pancakes\n200 g flour\n1 cup of milk\nMix and fry. '.repeat(2),
  url: null,
  uiLanguage: 'en' as const,
};

function model(...answers: (string | Error)[]) {
  const calls: Parameters<CallModel>[] = [];
  const call: CallModel = async (system, messages) => {
    calls.push([system, [...messages]]);
    const next = answers.shift();
    if (next === undefined || next instanceof Error) throw next ?? new Error('no answer');
    return next;
  };
  return { call, calls };
}

describe('AI reader', () => {
  it('turns a saved answer into a checked draft and sets the source itself', async () => {
    const { call } = model(`Here you go:\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``);
    const result = await extractRecipe({ ...input, url: 'https://example.com/pancakes' }, call);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.title.value).toBe('Pancakes');
    expect(result.draft.ingredients[1]?.confidence).toBe('low');
    expect(result.draft.source).toMatchObject({
      kind: 'url',
      url: 'https://example.com/pancakes',
      name: 'Example Kitchen',
    });
    expect(result.promptVersion).toBe('extract-3');
  });

  it('marks pasted text as source kind text', async () => {
    const { call } = model(JSON.stringify(GOOD));
    const result = await extractRecipe(input, call);
    expect(result.ok && result.draft.source.kind).toBe('text');
  });

  it('retries once with the problems listed, then accepts the corrected answer', async () => {
    const broken = { ...GOOD, ingredients: [{ ...GOOD.ingredients[0], unit: 'handful' }] };
    const { call, calls } = model(JSON.stringify(broken), JSON.stringify(GOOD));
    const result = await extractRecipe(input, call);
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(2);
    const retry = calls[1]?.[1] ?? [];
    expect(retry).toHaveLength(3);
    expect(retry[2]?.content).toContain('ingredients.0.unit');
  });

  it('gives up after the second bad answer', async () => {
    const { call, calls } = model('no json here', '{"title": 1}');
    expect(await extractRecipe(input, call)).toEqual({ ok: false, reason: 'invalid' });
    expect(calls).toHaveLength(2);
  });

  it('passes on that the text has no recipe, without a retry', async () => {
    const { call, calls } = model('{"notARecipe": true}');
    expect(await extractRecipe(input, call)).toEqual({ ok: false, reason: 'not_a_recipe' });
    expect(calls).toHaveLength(1);
  });

  it('reports a failing model call instead of throwing', async () => {
    const { call } = model(new Error('503'));
    expect(await extractRecipe(input, call)).toEqual({ ok: false, reason: 'model_error' });
  });

  it('cuts very long text and asks its questions in the app language', async () => {
    const { call, calls } = model(JSON.stringify(GOOD));
    await extractRecipe({ ...input, text: 'x'.repeat(100000), uiLanguage: 'it' }, call);
    expect(calls[0]?.[1][0]?.content.length).toBeLessThan(41000);
    expect(calls[0]?.[0]).toContain('Italian');
    expect(systemPrompt('de')).toContain('German');
  });

  it('finds the JSON object in a fenced answer', () => {
    expect(jsonFromAnswer('x {"a": 1} y')).toEqual({ a: 1 });
    expect(jsonFromAnswer('none')).toBeUndefined();
  });

  it('tells the model to keep adjectives out of the ingredient name', async () => {
    let system = '';
    await extractRecipe(
      {
        text: 'Pancakes: 200 g durchwachsener Speck, Mehl, Eier, Milch. Alles braten.',
        url: null,
        uiLanguage: 'en',
      },
      async (prompt) => {
        system = prompt;
        return '{"notARecipe": true}';
      },
    );
    expect(system).toContain(
      '"durchwachsener Speck" gives name "Speck" and preparation "durchwachsen"',
    );
    expect(system).toContain('"streaky bacon" gives name "bacon" and preparation "streaky"');
  });
});
