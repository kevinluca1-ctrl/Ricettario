/** @jest-environment node */
import { handleMode } from '../modes';
import { proposeVariant, variantRequestSchema, variantSystemPrompt } from '../variant';

const request = variantRequestSchema.parse({
  title: 'Lasagne',
  servings: 4,
  ingredients: [
    { index: 0, text: '250 g lasagne sheets' },
    { index: 1, text: '500 g minced beef' },
  ],
  diet: { name: 'Keto', thresholds: { carbsG: { max: 10 } } },
  catalog: ['Zucchini', 'Aubergine'],
});

const good = {
  substitutions: [
    {
      index: 0,
      action: 'replace',
      name: 'Zucchini',
      quantity: 400,
      unit: 'g',
      reason: 'Slices replace the sheets.',
    },
  ],
  summary: 'Zucchini layers.',
};

describe('diet variant proposal', () => {
  it('tells the model the diet and that the app does the numbers', () => {
    const prompt = variantSystemPrompt(request);
    expect(prompt).toContain('Diet: Keto');
    expect(prompt).toContain('carbsG: at most 10');
    expect(prompt).toContain('the app calculates them');
    expect(variantSystemPrompt({ ...request, feedback: 'carbsG is 40' })).toContain('carbsG is 40');
  });

  it('accepts a proposal and rejects lines that do not exist or incomplete replacements', async () => {
    expect((await proposeVariant(request, async () => JSON.stringify(good))).ok).toBe(true);
    const bad = { substitutions: [{ index: 9, action: 'remove' }] };
    expect(await proposeVariant(request, async () => JSON.stringify(bad))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const incomplete = { substitutions: [{ index: 0, action: 'replace', name: 'Zucchini' }] };
    expect(await proposeVariant(request, async () => JSON.stringify(incomplete))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('is served by the mode handler', async () => {
    const ok = await handleMode({ mode: 'variant', ...request }, async () => JSON.stringify(good));
    expect(ok?.status).toBe(200);
    expect(await handleMode({ mode: 'variant' }, async () => '{}')).toMatchObject({ status: 400 });
  });
});
