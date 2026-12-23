import type { SupabaseClient } from '@supabase/supabase-js';

import {
  aiErrorFrom,
  enrichWithAi,
  illustrateWithAi,
  readFilesWithAi,
  readWithAi,
  suggestIngredientsWithAi,
  composeWithAi,
  translateWithAi,
} from '../aiClient';
import { composeRequestSchema } from '../compose';

const ENVELOPE = {
  draft: {
    title: { value: 'Pancakes', confidence: 'high' },
    language: 'en',
    ingredients: [{ rawText: '200 g flour', name: 'flour', quantity: 200, unit: 'g' }],
    steps: [{ text: 'Mix.' }],
    source: { kind: 'text' },
  },
  reader: 'ai',
  promptVersion: 'extract-1',
  model: 'claude-sonnet-5-5',
  createdAt: 5,
};

function client(result: { data?: unknown; error?: unknown } | Error) {
  const invoke = jest.fn(async () => {
    if (result instanceof Error) throw result;
    return { data: result.data ?? null, error: result.error ?? null };
  });
  return { invoke, client: { functions: { invoke } } as unknown as SupabaseClient };
}

const input = { text: 'a recipe text that is long enough', url: null, uiLanguage: 'en' as const };
const status = (code: number, body?: unknown) => ({
  context: { status: code, json: async () => body },
});

describe('AI client', () => {
  it('sends the text to the function and checks the envelope', async () => {
    const { invoke, client: c } = client({ data: ENVELOPE });
    const result = await readWithAi(input, c);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', { body: input });
    expect(result.ok && result.envelope.reader).toBe('ai');
  });

  it('rejects an answer that does not match the draft contract', async () => {
    const { client: c } = client({ data: { draft: { title: 'x' }, reader: 'ai' } });
    expect(await readWithAi(input, c)).toEqual({ ok: false, error: 'ai_invalid' });
  });

  it('has no project: unavailable, without a network call', async () => {
    expect(await readWithAi(input, null)).toEqual({ ok: false, error: 'ai_unavailable' });
  });

  it.each([
    [status(401), 'ai_sign_in'],
    [status(403), 'ai_no_access'],
    [status(404), 'ai_unavailable'],
    [status(422, { error: 'not_a_recipe' }), 'ai_not_a_recipe'],
    [status(422, { error: 'invalid' }), 'ai_invalid'],
    [status(413), 'ai_too_large'],
    [status(429), 'ai_limit'],
    [status(422, { error: 'not_a_dish' }), 'ai_not_a_dish'],
    [status(502), 'ai_busy'],
    [{}, 'ai_offline'],
  ])('maps a failed call to a message', async (error, expected) => {
    expect(await aiErrorFrom(error)).toBe(expected);
    const { client: c } = client({ error });
    expect(await readWithAi(input, c)).toEqual({ ok: false, error: expected });
  });

  it('survives a thrown network error', async () => {
    const { client: c } = client(new Error('offline'));
    expect(await readWithAi(input, c)).toEqual({ ok: false, error: 'ai_offline' });
  });
});

describe('AI translation client', () => {
  const request = { texts: ['Eier', 'Backen.'], to: 'en' as const };

  it('sends the texts in translate mode and returns the translation', async () => {
    const { invoke, client: c } = client({ data: { texts: ['Eggs', 'Bake.'] } });
    expect(await translateWithAi(request, c)).toEqual({ ok: true, texts: ['Eggs', 'Bake.'] });
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'translate', ...request },
    });
  });

  it('rejects an answer with the wrong number of texts', async () => {
    const { client: c } = client({ data: { texts: ['Eggs'] } });
    expect(await translateWithAi(request, c)).toEqual({ ok: false, error: 'ai_invalid' });
  });

  it('maps no project, sign-in and network failures', async () => {
    expect(await translateWithAi(request, null)).toEqual({ ok: false, error: 'ai_unavailable' });
    const signedOut = client({ error: status(401) });
    expect(await translateWithAi(request, signedOut.client)).toEqual({
      ok: false,
      error: 'ai_sign_in',
    });
    expect(await translateWithAi(request, client(new Error('x')).client)).toEqual({
      ok: false,
      error: 'ai_offline',
    });
  });
});

describe('AI client with files', () => {
  const files = [{ kind: 'image' as const, mediaType: 'image/jpeg' as const, data: 'AAAA' }];

  it('sends the pages and the language, and checks the envelope', async () => {
    const { invoke, client: c } = client({ data: ENVELOPE });
    const result = await readFilesWithAi({ files, uiLanguage: 'it' }, c);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { files, uiLanguage: 'it' },
    });
    expect(result.ok).toBe(true);
  });

  it('reports files that are too large, no project and no network', async () => {
    const big = client({ error: status(413) });
    expect(await readFilesWithAi({ files, uiLanguage: 'en' }, big.client)).toEqual({
      ok: false,
      error: 'ai_too_large',
    });
    expect(await readFilesWithAi({ files, uiLanguage: 'en' }, null)).toEqual({
      ok: false,
      error: 'ai_unavailable',
    });
    expect(
      await readFilesWithAi({ files, uiLanguage: 'en' }, client(new Error('x')).client),
    ).toEqual({ ok: false, error: 'ai_offline' });
  });
});

describe('composeWithAi', () => {
  const request = composeRequestSchema.parse({ name: 'Lasagne', uiLanguage: 'en' });
  const recipe = {
    ingredientGroups: [{ label: 'Sauce', items: [{ name: 'tomato' }, { name: 'salt' }] }],
    steps: [{ text: 'Cook.' }],
  };

  it('sends the request in its mode and returns the checked recipe', async () => {
    const { invoke, client: c } = client({ data: { recipe } });
    const result = await composeWithAi(request, c);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'compose', ...request },
    });
    expect(result.ok && result.data.ingredientGroups[0]?.label).toBe('Sauce');
  });

  it('says that the feature is not available when the function does not know the mode yet', async () => {
    const old = client({ error: status(400, { error: 'bad_request' }) });
    expect(await composeWithAi(request, old.client)).toEqual({
      ok: false,
      error: 'ai_unavailable',
    });
    const notDish = client({ error: status(422, { error: 'not_a_dish' }) });
    expect(await composeWithAi(request, notDish.client)).toEqual({
      ok: false,
      error: 'ai_not_a_dish',
    });
  });
});

describe('enrichWithAi', () => {
  const body = {
    title: 'Carbonara',
    area: 'Italian',
    category: 'Pasta',
    tags: [],
    ingredients: ['Spaghetti'],
    instructions: 'Cook.',
    uiLanguage: 'en' as const,
    catalog: { themes: [], tags: [], cuisines: [], courses: [] },
  };

  it('sends the mode and checks the answer', async () => {
    const { invoke, client: c } = client({
      data: { enrichment: { themes: ['Roman cuisine'], tags: ['Pasta'], confidence: 'high' } },
    });
    const result = await enrichWithAi(body, c);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'enrich', ...body },
    });
    expect(result.ok && result.data.themes).toEqual(['Roman cuisine']);
  });

  it('maps a bad answer, the limit and being offline', async () => {
    expect(
      await enrichWithAi(body, client({ data: { enrichment: { difficulty: 'x' } } }).client),
    ).toEqual({ ok: false, error: 'ai_invalid' });
    expect(await enrichWithAi(body, client({ error: status(429) }).client)).toEqual({
      ok: false,
      error: 'ai_limit',
    });
    expect(await enrichWithAi(body, client(new Error('net')).client)).toEqual({
      ok: false,
      error: 'ai_offline',
    });
    expect(await enrichWithAi(body, null)).toEqual({ ok: false, error: 'ai_unavailable' });
  });
});

describe('illustrateWithAi', () => {
  const drawing = {
    image: { mediaType: 'image/jpeg', data: 'A'.repeat(200) },
    promptVersion: 'illustrate-1',
    model: 'flux',
  };

  it('sends the title and step and returns the checked drawing', async () => {
    const invoke = jest.fn().mockResolvedValue({ data: drawing, error: null });
    const result = await illustrateWithAi({ title: 'Cake', step: 'Bake it.' }, {
      functions: { invoke },
    } as unknown as SupabaseClient);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'illustrate', title: 'Cake', step: 'Bake it.' },
    });
    expect(result.ok && result.data.image.mediaType).toBe('image/jpeg');
  });

  it('calls an answer without an image invalid', async () => {
    const invoke = jest.fn().mockResolvedValue({ data: { image: { data: 'x' } }, error: null });
    const result = await illustrateWithAi({ title: 'Cake', step: 'Bake it.' }, {
      functions: { invoke },
    } as unknown as SupabaseClient);
    expect(result).toEqual({ ok: false, error: 'ai_invalid' });
  });
});

describe('suggestIngredientsWithAi', () => {
  const input = {
    title: 'Carbonara',
    servings: 2,
    steps: ['Fry.'],
    existing: ['spaghetti'],
    uiLanguage: 'en' as const,
  };

  it('sends the dish and returns the checked lines', async () => {
    const invoke = jest.fn().mockResolvedValue({
      data: {
        suggestion: {
          ingredients: [{ rawText: 'guanciale', name: 'guanciale', quantity: 150, unit: 'g' }],
        },
      },
      error: null,
    });
    const result = await suggestIngredientsWithAi(input, {
      functions: { invoke },
    } as unknown as SupabaseClient);
    expect(invoke).toHaveBeenCalledWith('ai-extract-recipe', {
      body: { mode: 'ingredients', ...input },
    });
    expect(result.ok && result.data.ingredients[0]?.amountBasis).toBe('estimate');
  });

  it('is unavailable without an account and invalid for a wrong answer', async () => {
    expect(await suggestIngredientsWithAi(input, null)).toEqual({
      ok: false,
      error: 'ai_unavailable',
    });
    const invoke = jest.fn().mockResolvedValue({ data: { suggestion: {} }, error: null });
    expect(
      await suggestIngredientsWithAi(input, { functions: { invoke } } as unknown as SupabaseClient),
    ).toEqual({ ok: false, error: 'ai_invalid' });
  });
});
