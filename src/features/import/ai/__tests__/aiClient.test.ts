import type { SupabaseClient } from '@supabase/supabase-js';

import { aiErrorFrom, readWithAi } from '../aiClient';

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
    [status(404), 'ai_unavailable'],
    [status(422, { error: 'not_a_recipe' }), 'ai_not_a_recipe'],
    [status(422, { error: 'invalid' }), 'ai_invalid'],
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
