/** @jest-environment node */
import { composeRequestSchema, composeRecipe, composeSystemPrompt } from '../compose';
import { handleMode } from '../modes';
import { providerFor } from '../providers';
import { usageModeOf } from '../quota';

const request = composeRequestSchema.parse({ name: 'Lasagne', servings: 6, uiLanguage: 'de' });
const good = {
  description: 'Geschichtete Nudeln.',
  prepMin: 30,
  cookMin: 45,
  restMin: 0,
  difficulty: 'medium',
  cuisine: 'Italienisch',
  course: 'Hauptgericht',
  ingredientGroups: [
    {
      label: 'Für die Soße',
      items: [
        { name: 'Hackfleisch', quantity: 500, unit: 'g' },
        { name: 'Basilikum', quantity: 1, unit: 'Handvoll' },
        { name: 'Salz', quantity: 0, unit: null },
      ],
    },
  ],
  steps: [{ text: 'Anbraten.', durationMin: 10 }],
};
const answer = (value: unknown) => async () => JSON.stringify(value);

describe('compose mode (the AI writes a whole recipe)', () => {
  it('asks for groups, the servings, and the limits the user set', () => {
    const prompt = composeSystemPrompt(
      composeRequestSchema.parse({
        name: 'Curry',
        servings: 2,
        maxMinutes: 30,
        diets: ['Vegan'],
        without: ['Erdnüsse'],
        uiLanguage: 'de',
        catalog: { cuisines: ['Indisch'] },
      }),
    );
    expect(prompt).toContain('exactly 2 servings');
    expect(prompt).toContain('at most 30 minutes');
    expect(prompt).toContain('It must fit: Vegan');
    expect(prompt).toContain(
      'It must not contain, not even as an optional ingredient or a tip: Erdnüsse',
    );
    expect(prompt).toContain('Group the ingredients');
    expect(prompt).toContain('Cuisines: Indisch');
    expect(prompt).toContain('in German');
    expect(prompt).toContain('Never give nutrition');
  });

  it('returns a checked recipe and tidies units and empty amounts', async () => {
    const result = await composeRecipe(request, answer(good));
    if (!result.ok) throw new Error(result.reason);
    const items = result.recipe.ingredientGroups[0]?.items;
    expect(items?.[0]).toMatchObject({ quantity: 500, unit: 'g' });
    expect(items?.[1]).toMatchObject({ unit: null, unitText: 'Handvoll' });
    expect(items?.[2]).toMatchObject({ quantity: null });
    expect(result.recipe.restMin).toBeNull();
  });

  it('keeps the wish and what is given in the user message, apart from the rules', async () => {
    let user = '';
    let system = '';
    await composeRecipe(
      composeRequestSchema.parse({
        name: 'Lasagne',
        wish: 'ohne Ofen',
        given: { ingredients: ['Nudeln'], steps: ['Kochen.'] },
      }),
      async (prompt, messages) => {
        system = prompt;
        user = String(messages[0]?.content);
        return JSON.stringify(good);
      },
    );
    expect(JSON.parse(user)).toEqual({
      dish: 'Lasagne',
      wish: 'ohne Ofen',
      ingredients: ['Nudeln'],
      steps: ['Kochen.'],
    });
    expect(system).not.toContain('ohne Ofen');
    expect(system).toContain('repeat what is given unchanged');
  });

  it('refuses a name that is no dish, and a recipe without a real ingredient list', async () => {
    expect(await composeRecipe(request, answer({ notADish: true }))).toEqual({
      ok: false,
      reason: 'not_a_dish',
    });
    const thin = { ...good, ingredientGroups: [{ label: null, items: [{ name: 'Nudeln' }] }] };
    expect(await composeRecipe(request, answer(thin))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('is a mode of the function, counted and answered by the free provider', async () => {
    const body = { mode: 'compose', name: 'Lasagne' };
    expect(usageModeOf(body)).toBe('compose');
    expect(providerFor('compose', () => undefined)).toBe('cloudflare');
    expect((await handleMode(body, answer(good)))?.status).toBe(200);
    expect((await handleMode({ mode: 'compose', name: 'x' }, answer(good)))?.status).toBe(400);
  });
});
