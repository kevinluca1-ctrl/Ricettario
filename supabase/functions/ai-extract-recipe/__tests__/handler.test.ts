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
  CF_ACCOUNT_ID: 'acct',
  CF_API_TOKEN: 'cf-secret',
};

let handler: Handler;
let mockUsageRows: { cost: number; created_at: string; mode?: string }[] = [];
let mockUsageError: unknown = null;
let mockSpendError: unknown = null;
/** The user's row in ai_access. 'limited' stands for a kind of access that has limits. */
let mockAccess: { plan: string } | null = null;
let mockAccessError: unknown = null;
const mockAccessAsked: string[] = [];
const mockSpent: { mode: string; cost: number }[] = [];
let modelAnswers: string[] = [];
let modelStatus = 200;
const modelBodies: { system: string; messages: { content: unknown }[] }[] = [];
const mealCalls: string[] = [];
const cloudflareCalls: {
  url: string;
  auth: string;
  type?: string;
  sent: Record<string, unknown>;
}[] = [];
let imageAnswer = 'A'.repeat(200);
let mealStatus = 200;
/** What the repository on GitHub was asked and sent. */
const gitHubCalls: { url: string; method: string; auth: string; sent: unknown }[] = [];
let gitHubStatus = 201;

jest.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, options?: { global?: { headers?: object } }) =>
    options?.global
      ? {
          from: (table: string) => ({
            select: () => ({
              gte: async () => ({ data: mockUsageRows, error: mockUsageError }),
              eq: (_column: string, user: string) => ({
                maybeSingle: async () => {
                  mockAccessAsked.push(`${table}:${user}`);
                  return { data: mockAccess, error: mockAccessError };
                },
              }),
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
    if (url.startsWith('https://api.cloudflare.com')) {
      const form = init?.body;
      const sent =
        form instanceof FormData ? Object.fromEntries(form.entries()) : JSON.parse(String(form));
      cloudflareCalls.push({
        url,
        auth: (init?.headers as Record<string, string>).authorization,
        type: (init?.headers as Record<string, string>)['content-type'],
        sent,
      });
      if (url.includes('/ai/run/')) {
        return new Response(JSON.stringify({ result: { image: imageAnswer }, success: true }), {
          status: modelStatus,
        });
      }
      const [first, ...rest] = sent.messages as { role: string; content: unknown }[];
      modelBodies.push({ system: String(first?.content ?? ''), messages: rest });
      const text = modelAnswers.shift() ?? '';
      return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
        status: modelStatus,
      });
    }
    if (url.startsWith('https://api.github.com')) {
      const method = init?.method ?? 'GET';
      gitHubCalls.push({
        url,
        method,
        auth: (init?.headers as Record<string, string>).authorization ?? '',
        sent: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return method === 'GET'
        ? new Response(JSON.stringify([{ number: 12, title: 'Larger text', body: 'Small' }]))
        : new Response(JSON.stringify({ number: 13, title: 'New' }), { status: gitHubStatus });
    }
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
  mockAccess = { plan: 'limited' };
  mockAccessError = null;
  mockAccessAsked.length = 0;
  mockSpent.length = 0;
  modelAnswers = [];
  modelStatus = 200;
  modelBodies.length = 0;
  mealCalls.length = 0;
  cloudflareCalls.length = 0;
  imageAnswer = 'A'.repeat(200);
  mealStatus = 200;
  gitHubCalls.length = 0;
  gitHubStatus = 201;
  env.THEMEALDB_KEY = 'meal-key';
  env.GITHUB_ISSUES_TOKEN = 'issues-only';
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

describe('Edge Function: who may use the AI', () => {
  const FULL = [{ cost: 400, created_at: new Date().toISOString() }];

  it('refuses the AI to an account the owner has not approved, and spends nothing', async () => {
    mockAccess = null;
    for (const body of [READ, { mode: 'dish', name: 'creme brulee' }, { files: [] }]) {
      const response = await call(body);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'no_access' });
    }
    expect(mockAccessAsked[0]).toBe('ai_access:u1');
    expect(modelBodies).toHaveLength(0);
    expect(mockSpent).toHaveLength(0);
  });

  it('refuses an unknown kind of call too, so a new one is never open by mistake', async () => {
    mockAccess = null;
    expect((await call({ mode: 'something_new' })).status).toBe(403);
  });

  it('leaves TheMealDB open to everybody who signed in, with its daily limit', async () => {
    mockAccess = null;
    expect((await call({ mode: 'themealdb', query: 'pie' })).status).toBe(200);
    expect(mockAccessAsked).toHaveLength(0);
    mockUsageRows = [{ cost: 150, created_at: new Date().toISOString(), mode: 'themealdb' }];
    expect((await call({ mode: 'themealdb', query: 'pie' })).status).toBe(429);
  });

  it('calls no AI when the table is missing or cannot be read', async () => {
    mockAccessError = { code: 'PGRST205' };
    expect((await call(READ)).status).toBe(503);
    expect(modelBodies).toHaveLength(0);
    expect(mockSpent).toHaveLength(0);
  });

  it('never refuses the family, but counts what it uses', async () => {
    mockUsageRows = FULL;
    expect((await call(READ)).status).toBe(429);

    mockAccess = { plan: 'family' };
    modelAnswers = [JSON.stringify(DRAFT)];
    expect((await call(READ)).status).toBe(200);
    expect(mockSpent).toEqual([{ mode: 'read', cost: 5 }]);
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
    const many = Array.from({ length: 11 }, () => image);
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

describe('Edge Function: free provider and drawings', () => {
  const ENRICH = { mode: 'enrich', title: 'Carbonara', uiLanguage: 'en' };
  const ENRICHED = JSON.stringify({ tags: ['Pasta'], confidence: 'high' });
  const anthropicCalls = () =>
    (global.fetch as jest.Mock).mock.calls.filter(([url]) =>
      String(url).startsWith('https://api.anthropic.com'),
    ).length;

  beforeEach(() => {
    delete env.AI_PROVIDER_ENRICH;
    env.CF_ACCOUNT_ID = 'acct';
    env.CF_API_TOKEN = 'cf-secret';
    (global.fetch as jest.Mock).mockClear();
  });

  it('answers a basic mode from Cloudflare with the account and token, and says so', async () => {
    modelAnswers = [ENRICHED];
    const response = await call(ENRICH);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.provider).toBe('cloudflare');
    expect(body.model).toBe('@cf/mistralai/mistral-small-3.1-24b-instruct');
    expect(cloudflareCalls[0]?.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acct/ai/v1/chat/completions',
    );
    expect(cloudflareCalls[0]?.auth).toBe('Bearer cf-secret');
    expect(anthropicCalls()).toBe(0);
  });

  it('keeps reading a page on Anthropic', async () => {
    modelAnswers = [JSON.stringify(DRAFT)];
    const response = await call(READ);
    expect(response.status).toBe(200);
    expect(cloudflareCalls).toHaveLength(0);
    expect(anthropicCalls()).toBe(1);
  });

  it('lets one mode be switched back with its own secret', async () => {
    env.AI_PROVIDER_ENRICH = 'anthropic';
    modelAnswers = [ENRICHED];
    const body = await (await call(ENRICH)).json();
    expect(body.provider).toBe('anthropic');
    expect(cloudflareCalls).toHaveLength(0);
  });

  it('sends a photo to the free model as a data URL', async () => {
    modelAnswers = [JSON.stringify({ candidates: [{ name: 'Lasagne', confidence: 'high' }] })];
    await call({ mode: 'recognize', image: { mediaType: 'image/jpeg', data: 'AAAA' } });
    const user = (cloudflareCalls[0]?.sent.messages as { content: unknown }[])[1];
    expect(JSON.stringify(user)).toContain('data:image/jpeg;base64,AAAA');
  });

  it('suggests ingredients on the free provider and counts them as the free pool', async () => {
    modelAnswers = [JSON.stringify({ ingredients: [{ rawText: 'salt', name: 'salt' }] })];
    const response = await call({ mode: 'ingredients', title: 'Soup', servings: 4 });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.suggestion.ingredients).toHaveLength(1);
    expect(body.provider).toBe('cloudflare');
    expect(anthropicCalls()).toBe(0);
  });

  it('says "used up for now" when the free allowance is gone, without spending Anthropic', async () => {
    modelStatus = 429;
    const response = await call(ENRICH);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'rate_limited', window: 'provider' });
    expect(anthropicCalls()).toBe(0);
  });

  it('fails cleanly, and never falls back to the paid key, when Cloudflare is not set up', async () => {
    delete env.CF_API_TOKEN;
    const response = await call(ENRICH);
    expect(response.status).toBe(502);
    expect(anthropicCalls()).toBe(0);
  });

  const SCENE = '{"scene": "Golden bacon cubes sizzling in a plain steel pan"}';
  const STEP = { mode: 'illustrate', title: 'Carbonara', step: 'Fry the bacon.' };
  const images = () => cloudflareCalls.filter((one) => one.url.includes('/ai/run/'));

  it('makes one image, checks it and counts it as illustrate', async () => {
    modelAnswers = [SCENE, '{"writing": false}'];
    const response = await call(STEP);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.image).toEqual({ mediaType: 'image/jpeg', data: imageAnswer });
    expect(body.model).toBe('@cf/black-forest-labs/flux-2-klein-4b');
    expect(mockSpent).toEqual([{ mode: 'illustrate', cost: 3 }]);
    expect(images()).toHaveLength(1);
    expect(images()[0]?.url).toContain('/ai/run/@cf/black-forest-labs/flux-2-klein-4b');
    expect(images()[0]?.sent.prompt).toContain('Golden bacon cubes');
    // The form sets its own type with the boundary.
    expect(images()[0]?.type).toBeUndefined();
    // The finished image went to the check.
    expect(JSON.stringify(modelBodies[1]?.messages)).toContain(imageAnswer);
  });

  it('never returns an image with writing in it', async () => {
    modelAnswers = [SCENE, ...Array.from({ length: 3 }, () => '{"writing": true}')];
    const response = await call(STEP);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'writing' });
    expect(images()).toHaveLength(3);
  });

  it('refuses a bad image request, an empty answer and an exhausted allowance', async () => {
    expect((await call({ mode: 'illustrate', title: '', step: 'x' })).status).toBe(400);
    imageAnswer = 'short';
    modelAnswers = [SCENE];
    expect((await call(STEP)).status).toBe(502);
    modelStatus = 429;
    expect((await call(STEP)).status).toBe(429);
  });

  it('stops drawings at their own day cap while text modes still work', async () => {
    mockUsageRows = Array.from({ length: 60 }, () => ({
      cost: 2,
      created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      mode: 'illustrate',
    }));
    const refused = await call({ mode: 'illustrate', title: 'Cake', step: 'Bake it.' });
    expect(refused.status).toBe(429);
    modelAnswers = [ENRICHED];
    expect((await call(ENRICH)).status).toBe(200);
  });
});

describe('Edge Function: feedback of family and friends', () => {
  const SAID = { mode: 'feedback', said: 'La scritta è troppo piccola.', uiLanguage: 'it' };
  const TIDY = {
    kind: 'wish',
    title: 'Text is too small',
    text: 'The user finds the text too small.',
    own: { title: 'Scritta troppo piccola', text: 'La scritta è troppo piccola.' },
    similar: { number: 12, title: 'Testo più grande' },
  };
  const CONFIRMED = {
    mode: 'feedback_send',
    id: '0f1e2d3c-0000-4000-8000-000000000001',
    kind: 'wish',
    title: TIDY.title,
    text: TIDY.text,
    own: TIDY.own,
    language: 'it',
    page: null,
    version: '1.0.1',
    similar: null,
  };

  beforeEach(() => {
    mockAccess = { plan: 'family' };
  });

  it('is only for them: another account is refused before anything is asked', async () => {
    mockAccess = { plan: 'limited' };
    expect((await call(SAID)).status).toBe(403);
    expect((await call(CONFIRMED)).status).toBe(403);
    expect(modelBodies).toHaveLength(0);
    expect(gitHubCalls).toHaveLength(0);
    expect(mockSpent).toHaveLength(0);
  });

  it('shows first what would be public, and sends nothing yet', async () => {
    modelAnswers = [JSON.stringify(TIDY)];
    const response = await call(SAID);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ preview: TIDY });
    expect(gitHubCalls.map(({ method }) => method)).toEqual(['GET']);
    expect(gitHubCalls[0]?.url).toContain('/repos/kevinluca1-ctrl/Ricettario/issues');
  });

  it('makes the issue with the key of the function', async () => {
    const response = await call(CONFIRMED);
    expect(await response.json()).toEqual({ number: 13 });
    const made = gitHubCalls.find(({ method }) => method === 'POST');
    expect(made?.auth).toBe('Bearer issues-only');
    expect(made?.sent).toMatchObject({ title: 'Text is too small' });
    expect(modelBodies).toHaveLength(0);
  });

  it('never tells who said it', async () => {
    await call(CONFIRMED);
    expect(JSON.stringify(gitHubCalls)).not.toContain('u1');
  });

  it('says that it is not set up as long as the key is missing', async () => {
    env.GITHUB_ISSUES_TOKEN = undefined;
    const response = await call(SAID);
    expect(response.status).toBe(404);
    expect(modelBodies).toHaveLength(0);
  });

  it('says so when GitHub refuses the key', async () => {
    gitHubStatus = 401;
    expect((await call(CONFIRMED)).status).toBe(502);
  });

  it('refuses a text that is no feedback request', async () => {
    expect((await call({ ...SAID, said: 'a' })).status).toBe(400);
    expect((await call({ ...CONFIRMED, id: 'x' })).status).toBe(400);
  });

  it('has a daily limit although the family has none, apart from the AI calls', async () => {
    const at = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    mockUsageRows = [{ cost: 5000, created_at: at, mode: 'enrich' }];
    expect((await call(CONFIRMED)).status).toBe(200);
    mockUsageRows = [{ cost: 80, created_at: at, mode: 'feedback' }];
    expect((await call(CONFIRMED)).status).toBe(429);
  });
});
