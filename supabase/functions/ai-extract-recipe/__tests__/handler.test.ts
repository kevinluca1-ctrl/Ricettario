/** @jest-environment node */
// Runs the real Edge Function handler (index.ts) in Jest with Deno, Supabase, the model and
// TheMealDB replaced by fakes. Catches wiring mistakes the pure-logic tests cannot see:
// auth, the spending limit, mode routing, files, Word and the answers' status codes.
type Handler = (request: Request) => Response | Promise<Response>;

const env: Record<string, string | undefined> = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'anon',
  ANTHROPIC_API_KEY: 'secret-model-key',
  THEMEALDB_KEY: 'meal-key',
};

let handler: Handler;
let mockUsageRows: { cost: number; created_at: string }[] = [];
let mockUsageError: unknown = null;
let mockSpendError: unknown = null;
const mockSpent: { mode: string; cost: number }[] = [];
let modelAnswers: string[] = [];
let modelStatus = 200;
const modelBodies: { system: string; messages: { content: unknown }[] }[] = [];
const mealCalls: string[] = [];
let mealStatus = 200;

jest.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, options?: { global?: { headers?: object } }) =>
    options?.global
      ? {
          from: () => ({
            select: () => ({
              gte: async () => ({ data: mockUsageRows, error: mockUsageError }),
            }),
            insert: async (row: { mode: string; cost: number }) => {
              if (!mockSpendError) mockSpent.push(row);
              return { error: mockSpendError };
            },
          }),
        }
      : {
          auth: {
            getUser: async (token: string) =>
              token === 'good'
                ? { data: { user: { id: 'u1' } }, error: null }
                : { data: { user: null }, error: { message: 'bad' } },
          },
        },
}));

const DRAFT = {
  title: { value: 'Pancakes', confidence: 'high' },
  language: 'en',
  servings: { value: 4, confidence: 'high' },
  ingredients: [{ rawText: '200 g flour', name: 'flour', quantity: 200, unit: 'g' }],
  steps: [{ text: 'Mix.' }],
  source: { name: null, author: null },
};
const DISH = { cuisine: 'French', difficulty: 'medium', confidence: 'high' };

beforeAll(async () => {
  (globalThis as unknown as { Deno: object }).Deno = {
    env: { get: (name: string) => env[name] },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://api.anthropic.com')) {
      modelBodies.push(JSON.parse(String(init?.body)));
      const text = modelAnswers.shift() ?? '';
      return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), {
        status: modelStatus,
      });
    }
    mealCalls.push(url);
    return new Response(JSON.stringify({ meals: [{ idMeal: '1', strMeal: 'Pie' }] }), {
      status: mealStatus,
    });
  }) as unknown as typeof fetch;
  require('../index');
});

beforeEach(() => {
  mockUsageRows = [];
  mockUsageError = null;
  mockSpendError = null;
  mockSpent.length = 0;
  modelAnswers = [];
  modelStatus = 200;
  modelBodies.length = 0;
  mealCalls.length = 0;
  mealStatus = 200;
  env.THEMEALDB_KEY = 'meal-key';
});

function call(body: unknown, token: string | null = 'good', method = 'POST') {
  return handler(
    new Request('https://example.supabase.co/functions/v1/ai-extract-recipe', {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body:
        method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    }),
  );
}

const READ = {
  text: 'Pancakes: mix 200 g flour with milk and fry them in a pan.',
  uiLanguage: 'en',
};

describe('Edge Function: access and spending limit', () => {
  it('answers preflight and refuses other methods', async () => {
    const options = await call(null, null, 'OPTIONS');
    expect(options.headers.get('access-control-allow-origin')).toBe('*');
    expect((await call(null, 'good', 'GET')).status).toBe(405);
  });

  it('needs a signed-in user', async () => {
    expect((await call(READ, null)).status).toBe(401);
    expect((await call(READ, 'bad')).status).toBe(401);
    expect(modelBodies).toHaveLength(0);
    expect(mockSpent).toHaveLength(0);
  });

  it('refuses everything, without calling the model, when the usage table is missing', async () => {
    mockUsageError = { code: 'PGRST205' };
    const response = await call(READ);
    expect(response.status).toBe(503);
    expect(modelBodies).toHaveLength(0);
  });

  it('refuses when the usage cannot be written', async () => {
    mockSpendError = { code: '42501' };
    modelAnswers = [JSON.stringify(DRAFT)];
    expect((await call(READ)).status).toBe(503);
    expect(modelBodies).toHaveLength(0);
  });

  it('answers 429 over the limit and spends nothing', async () => {
    mockUsageRows = [{ cost: 40, created_at: new Date().toISOString() }];
    const response = await call(READ);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'rate_limited', window: 'hour' });
    expect(modelBodies).toHaveLength(0);
    expect(mockSpent).toHaveLength(0);
  });

  it('counts the weight of each kind of call', async () => {
    modelAnswers = [
      JSON.stringify(DRAFT),
      JSON.stringify(['Eggs']),
      JSON.stringify(DISH),
      JSON.stringify(DRAFT),
    ];
    await call(READ);
    await call({ mode: 'translate', texts: ['Eier'], to: 'en' });
    await call({ mode: 'dish', name: 'creme brulee', uiLanguage: 'en' });
    await call({ mode: 'themealdb', query: 'pie' });
    await call({ files: [{ kind: 'image', mediaType: 'image/jpeg', data: 'AAAA' }] });
    expect(mockSpent).toEqual([
      { mode: 'read', cost: 5 },
      { mode: 'translate', cost: 3 },
      { mode: 'dish', cost: 1 },
      { mode: 'themealdb', cost: 1 },
      { mode: 'read_files', cost: 8 },
    ]);
  });
});

describe('Edge Function: modes', () => {
  it('reads a recipe from text and sets the source address itself', async () => {
    modelAnswers = [JSON.stringify(DRAFT)];
    const response = await call({ ...READ, url: 'https://example.com/pancakes' });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.reader).toBe('ai');
    expect(body.draft.source).toMatchObject({ kind: 'url', url: 'https://example.com/pancakes' });
    expect(modelBodies[0]?.system).toContain('You read a recipe');
  });

  it('rejects short text, bad JSON and a text that is not a recipe', async () => {
    expect((await call({ text: 'too short' })).status).toBe(400);
    expect((await call('{not json')).status).toBe(400);
    modelAnswers = ['{"notARecipe": true}'];
    expect((await call(READ)).status).toBe(422);
  });

  it('maps a model outage to 502 and keeps the key out of answers', async () => {
    modelStatus = 529;
    const response = await call(READ);
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain('secret-model-key');
  });

  it('translates and refuses an answer that changes a number', async () => {
    modelAnswers = [JSON.stringify(['Bake 25 minutes.'])];
    const ok = await call({ mode: 'translate', texts: ['25 Minuten backen.'], to: 'en' });
    expect(await ok.json()).toMatchObject({ texts: ['Bake 25 minutes.'] });
    modelAnswers = [JSON.stringify(['Bake 30 minutes.']), JSON.stringify(['Bake 30 minutes.'])];
    const bad = await call({ mode: 'translate', texts: ['25 Minuten backen.'], to: 'en' });
    expect(bad.status).toBe(422);
    expect((await call({ mode: 'translate', texts: [1] })).status).toBe(400);
  });

  it('suggests a dish and refuses a missing name', async () => {
    modelAnswers = [JSON.stringify(DISH)];
    const response = await call({ mode: 'dish', name: 'creme brulee', uiLanguage: 'it' });
    expect((await response.json()).dish.cuisine).toBe('French');
    expect(modelBodies[0]?.messages[0]?.content).toContain('creme brulee');
    expect((await call({ mode: 'dish', name: ' ' })).status).toBe(400);
  });

  it('searches TheMealDB with the secret key, or the test key without it', async () => {
    const response = await call({ mode: 'themealdb', query: 'pie' });
    expect((await response.json()).meals[0].strMeal).toBe('Pie');
    expect(mealCalls[0]).toBe('https://www.themealdb.com/api/json/v2/meal-key/search.php?s=pie');
    delete env.THEMEALDB_KEY;
    await call({ mode: 'themealdb', id: '52772' });
    expect(mealCalls[1]).toBe('https://www.themealdb.com/api/json/v1/1/lookup.php?i=52772');
    mealStatus = 500;
    expect((await call({ mode: 'themealdb', query: 'pie' })).status).toBe(502);
    expect((await call({ mode: 'themealdb', query: 'x' })).status).toBe(400);
  });
});

describe('Edge Function: scans, PDF and Word files', () => {
  const image = { kind: 'image', mediaType: 'image/jpeg', data: 'AAAA' };

  it('sends scans to the model as images in page order and marks the source as photos', async () => {
    modelAnswers = [JSON.stringify(DRAFT)];
    const response = await call({ files: [image, { ...image, data: 'BBBB' }], uiLanguage: 'it' });
    expect(response.status).toBe(200);
    expect((await response.json()).draft.source.kind).toBe('photo_text');
    const content = modelBodies[0]?.messages[0]?.content as { type: string }[];
    expect(content.map((block) => block.type)).toEqual(['text', 'image', 'text', 'image']);
  });

  it('sends a PDF as a document', async () => {
    modelAnswers = [JSON.stringify(DRAFT)];
    const response = await call({ files: [{ kind: 'pdf', data: 'JVBERi0=' }] });
    expect((await response.json()).draft.source.kind).toBe('pdf');
    const content = modelBodies[0]?.messages[0]?.content as { type: string }[];
    expect(content.map((block) => block.type)).toEqual(['document']);
  });

  // Word files load mammoth with a dynamic import, which Jest cannot run; that path was
  // checked by hand against a real .docx (docs/STATUS.md 3.6).

  it('answers 413 for too many pages or too much data, 400 for a bad list', async () => {
    const many = Array.from({ length: 7 }, () => image);
    expect((await call({ files: many })).status).toBe(413);
    const big = { ...image, data: 'A'.repeat(7_000_001) };
    expect((await call({ files: [big] })).status).toBe(413);
    expect((await call({ files: [] })).status).toBe(400);
    expect((await call({ files: 'x' })).status).toBe(400);
    expect(modelBodies).toHaveLength(0);
  });
});

describe('Edge Function: enrichment and phase 4 modes', () => {
  const ENRICH = { mode: 'enrich', title: 'Carbonara', uiLanguage: 'en' };
  const ENRICHED = { themes: ['Roman cuisine'], tags: ['Pasta'], confidence: 'high' };

  it('counts each new mode under its own name and weight', async () => {
    modelAnswers = [
      JSON.stringify(ENRICHED),
      JSON.stringify({ candidates: [{ name: 'Lasagne', confidence: 'high' }] }),
      JSON.stringify({
        steps: [{ from: 0, text: 'Bake.', temperatureC: 180, durationMin: 30 }],
      }),
      JSON.stringify({ substitutions: [], summary: '' }),
      JSON.stringify({
        familyLabel: 'Pastries',
        members: [{ localName: 'Börek' }],
        originStatus: 'unknown',
      }),
    ];
    await call(ENRICH);
    await call({ mode: 'recognize', image: { mediaType: 'image/jpeg', data: 'AAAA' } });
    await call({
      mode: 'optimize',
      title: 'Cake',
      ingredients: ['flour'],
      steps: [{ text: 'Bake.' }],
    });
    await call({
      mode: 'variant',
      title: 'Cake',
      servings: 4,
      ingredients: [{ index: 0, text: 'flour' }],
      diet: { name: 'Keto' },
    });
    await call({ mode: 'family', title: 'Börek' });
    expect(mockSpent).toEqual([
      { mode: 'enrich', cost: 3 },
      { mode: 'recognize', cost: 6 },
      { mode: 'optimize', cost: 6 },
      { mode: 'variant', cost: 8 },
      { mode: 'family', cost: 4 },
    ]);
  });

  it('answers 400 for a bad request and 422 when the model stays invalid', async () => {
    expect((await call({ mode: 'enrich' })).status).toBe(400);
    modelAnswers = ['nope', 'still nope'];
    expect((await call(ENRICH)).status).toBe(422);
  });

  it('refuses an unsafe optimized method even when the model insists', async () => {
    const unsafe = JSON.stringify({
      steps: [{ from: 0, text: 'Serve the chicken rare.', temperatureC: 200, durationMin: 60 }],
    });
    modelAnswers = [unsafe, unsafe];
    const response = await call({
      mode: 'optimize',
      title: 'Roast chicken',
      ingredients: ['chicken'],
      steps: [{ text: 'Roast the chicken.', temperatureC: 200, durationMin: 60 }],
    });
    expect(response.status).toBe(422);
  });

  it('does not crash on a body that is not an object', async () => {
    expect((await call('null')).status).toBe(400);
    expect((await call('[]')).status).toBe(400);
  });
});
