/** @jest-environment node */
import {
  ENRICH_PROMPT_VERSION,
  enrichRecipe,
  enrichRequestSchema,
  enrichSystemPrompt,
} from '../enrich';
import { handleMode } from '../modes';
import { usageModeOf } from '../quota';

const request = enrichRequestSchema.parse({
  title: 'Spaghetti alla Carbonara',
  area: 'Italian',
  category: 'Pasta',
  tags: ['Pasta'],
  ingredients: ['Spaghetti', 'Guanciale', 'Pecorino Romano', 'Egg yolk'],
  instructions: 'Boil the pasta. Fry the guanciale. Mix with eggs and cheese off the heat.',
  uiLanguage: 'de',
  catalog: {
    themes: ['Römische Küche', 'Cucina povera'],
    tags: ['Pasta', 'Ei'],
    cuisines: ['Italienisch'],
    courses: ['Hauptgericht'],
  },
});

const answer = {
  localDishName: 'Spaghetti alla carbonara',
  cuisine: 'Italienisch',
  course: 'Hauptgericht',
  tags: ['Pasta', 'Ei'],
  themes: ['Römische Küche'],
  difficulty: 'medium',
  servings: 4,
  prepMin: 10,
  cookMin: 15,
  origin: { placeName: 'Rome', countryCode: 'IT' },
  confidence: 'high',
};

describe('enrichment of an open-database recipe', () => {
  it('tells the model the library names and forbids inventing', () => {
    const prompt = enrichSystemPrompt(request);
    // Older versions of the app send feasts and traditions in a list of their own.
    expect(prompt).toContain('Tags: Pasta; Ei; Römische Küche; Cucina povera');
    expect(prompt).toContain('Use one of them exactly whenever it fits');
    expect(prompt).toContain('never invent');
    expect(prompt).toContain('German');
  });

  it('returns the checked suggestions with the prompt version', async () => {
    const calls: string[] = [];
    const result = await enrichRecipe(request, async (_system, messages) => {
      calls.push(String(messages[0]?.content));
      return JSON.stringify(answer);
    });
    expect(result.ok && result.enrichment).toMatchObject({
      themes: ['Römische Küche'],
      cuisine: 'Italienisch',
      origin: { placeName: 'Rome', countryCode: 'IT' },
      servings: 4,
    });
    expect(result.ok && result.promptVersion).toBe(ENRICH_PROMPT_VERSION);
    expect(calls[0]).toContain('Guanciale');
    expect(calls[0]).toContain('Mix with eggs');
  });

  it('retries once with the problem, then gives up', async () => {
    let count = 0;
    const good = await enrichRecipe(request, async () => {
      count++;
      return count === 1 ? '{"difficulty": "extreme"}' : JSON.stringify(answer);
    });
    expect(good.ok).toBe(true);
    expect(count).toBe(2);
    const bad = await enrichRecipe(request, async () => 'sorry');
    expect(bad).toEqual({ ok: false, reason: 'invalid' });
    const down = await enrichRecipe(request, async () => {
      throw new Error('503');
    });
    expect(down).toEqual({ ok: false, reason: 'model_error' });
  });

  it('is served through the mode handler with the right status codes', async () => {
    const ok = await handleMode({ mode: 'enrich', ...request }, async () => JSON.stringify(answer));
    expect(ok?.status).toBe(200);
    expect(await handleMode({ mode: 'enrich', title: '' }, async () => '{}')).toMatchObject({
      status: 400,
    });
    expect(await handleMode({ mode: 'enrich', ...request }, async () => 'no')).toMatchObject({
      status: 422,
    });
    expect(
      await handleMode({ mode: 'enrich', ...request }, async () => {
        throw new Error('x');
      }),
    ).toMatchObject({ status: 502 });
    expect(await handleMode({ mode: 'unknown' }, async () => '{}')).toBeNull();
  });

  it('counts each mode under its own name', () => {
    expect(usageModeOf({ mode: 'enrich' })).toBe('enrich');
    expect(usageModeOf({ mode: 'variant' })).toBe('variant');
    expect(usageModeOf({ files: [] })).toBe('read_files');
    expect(usageModeOf({ mode: 'whatever' })).toBe('read');
  });
});
