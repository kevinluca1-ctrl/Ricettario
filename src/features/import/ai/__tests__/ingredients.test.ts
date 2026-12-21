/** @jest-environment node */
import {
  ingredientsRequestSchema,
  ingredientsSystemPrompt,
  suggestIngredients,
} from '../ingredients';
import { handleMode } from '../modes';

const request = ingredientsRequestSchema.parse({
  title: 'Carbonara',
  servings: 2,
  steps: ['Fry 150 g guanciale.', 'Mix the eggs.'],
  existing: ['spaghetti'],
});
const good = {
  ingredients: [
    { rawText: 'guanciale', name: 'guanciale', quantity: 150, unit: 'g', amountBasis: 'steps' },
    { rawText: 'eggs', name: 'egg', quantity: 3, unit: 'pc', amountBasis: 'estimate' },
    { rawText: 'black pepper', name: 'black pepper', amountBasis: 'none' },
  ],
};

describe('ingredient suggestion', () => {
  it('tells the model to copy amounts from the steps and to skip what exists', () => {
    const prompt = ingredientsSystemPrompt(request);
    expect(prompt).toContain('"amountBasis": "steps"');
    expect(prompt).toContain('Never repeat an ingredient of the list "existing"');
    expect(prompt).toContain('for 2 servings');
    expect(prompt).toContain('Never give nutrition');
  });

  it('sends only title, servings, method and existing names', async () => {
    const seen: unknown[] = [];
    await suggestIngredients(request, async (_system, messages) => {
      seen.push(messages);
      return JSON.stringify(good);
    });
    const text = JSON.stringify(seen);
    expect(text).toContain('Fry 150 g guanciale.');
    expect(text).toContain('spaghetti');
  });

  it('returns checked lines and fills in missing amounts as none', async () => {
    const result = await suggestIngredients(request, async () => JSON.stringify(good));
    expect(result.ok && result.suggestion.ingredients).toHaveLength(3);
    expect(result.ok && result.suggestion.ingredients[2]).toMatchObject({
      quantity: null,
      unit: null,
      amountBasis: 'none',
    });
  });

  it('moves a unit the app does not know to the unit text, and retries a broken answer once', async () => {
    const odd = JSON.stringify({
      ingredients: [{ rawText: 'x', name: 'x', quantity: 1, unit: 'handful' }],
    });
    const result = await suggestIngredients(request, async () => odd);
    expect(result.ok && result.suggestion.ingredients[0]).toMatchObject({
      unit: null,
      unitText: 'handful',
    });
    let calls = 0;
    const broken = await suggestIngredients(request, async () => {
      calls++;
      return '{"ingredients": "none"}';
    });
    expect(broken).toEqual({ ok: false, reason: 'invalid' });
    expect(calls).toBe(2);
  });

  it('is served by the mode handler', async () => {
    expect(
      await handleMode({ mode: 'ingredients', ...request }, async () => JSON.stringify(good)),
    ).toMatchObject({ status: 200, body: { suggestion: { ingredients: expect.any(Array) } } });
    expect(await handleMode({ mode: 'ingredients' }, async () => '{}')).toMatchObject({
      status: 400,
    });
  });
});
