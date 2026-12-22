import {
  cleanScene,
  illustrateStep,
  imageTypeOf,
  MAX_IMAGE_ATTEMPTS,
  sceneProblem,
} from '../illustrate';
import {
  chatAnswerText,
  chatRequestBody,
  DEFAULT_PROVIDER,
  imageFromAnswer,
  imagePrompt,
  imageRequestForm,
  ProviderError,
  providerFailure,
  providerFor,
  toChatMessages,
} from '../providers';
import { CALL_COST, checkQuota, type UsageMode } from '../quota';

const none = () => undefined;

describe('provider table', () => {
  it('has a provider for every mode and keeps reading on the paid one', () => {
    for (const mode of Object.keys(CALL_COST) as UsageMode[]) {
      expect(DEFAULT_PROVIDER[mode]).toBeDefined();
    }
    expect(providerFor('read', none)).toBe('anthropic');
    expect(providerFor('read_files', none)).toBe('anthropic');
    expect(providerFor('enrich', none)).toBe('cloudflare');
  });

  it('lets a secret switch one mode and ignores nonsense', () => {
    const secret = (name: string) => (name === 'AI_PROVIDER_ENRICH' ? ' Anthropic ' : 'nonsense');
    expect(providerFor('enrich', secret)).toBe('anthropic');
    expect(providerFor('dish', secret)).toBe('cloudflare');
    expect(providerFor('read', () => 'nonsense')).toBe('anthropic');
  });
});

describe('chat translation', () => {
  it('puts the system prompt first and turns a photo into a data URL', () => {
    const messages = toChatMessages('Be exact.', [
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What dish?' },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } },
        ],
      },
      { role: 'assistant', content: 'Maybe lasagne.' },
    ]);
    expect(messages[0]).toEqual({ role: 'system', content: 'Be exact.' });
    expect(messages[1]?.content).toEqual([
      { type: 'text', text: 'What dish?' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
    ]);
    expect(messages[2]).toEqual({ role: 'assistant', content: 'Maybe lasagne.' });
  });

  it('refuses a PDF, which only the paid provider can read', () => {
    expect(() =>
      toChatMessages('x', [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: 'A' },
            },
          ],
        },
      ]),
    ).toThrow(ProviderError);
  });

  it('builds the request and reads the answer', () => {
    expect(chatRequestBody('s', [{ role: 'user', content: 'hi' }], 100)).toMatchObject({
      model: '@cf/mistralai/mistral-small-3.1-24b-instruct',
      max_tokens: 100,
    });
    expect(chatAnswerText({ choices: [{ message: { content: '{"a":1}' } }] })).toBe('{"a":1}');
    expect(() => chatAnswerText({ choices: [] })).toThrow(ProviderError);
    expect(() => chatAnswerText(null)).toThrow(ProviderError);
  });

  it('tells an exhausted allowance from another failure', () => {
    expect(providerFailure(429).kind).toBe('exhausted');
    expect(providerFailure(500).kind).toBe('failed');
  });
});

describe('drawings', () => {
  it('reads the image from either answer shape and refuses an empty one', () => {
    const image = 'A'.repeat(200);
    expect(imageFromAnswer({ result: { image } })).toBe(image);
    expect(imageFromAnswer({ image })).toBe(image);
    expect(() => imageFromAnswer({ result: { image: 'x' } })).toThrow(ProviderError);
  });

  // Found on the phone: "Step:" and invented words were painted into the images, because the
  // prompt held the step's text and asked for "no text, no letters, no numbers".
  it('never names writing in the image prompt, not even to forbid it', () => {
    const prompt = imagePrompt('a whisk resting in pale pancake batter in a bowl');
    expect(prompt).not.toMatch(/\b(no|not|without|text|letters?|numbers?|words?|step|dish)\b/i);
    expect(prompt).not.toMatch(/\d|:/);
  });

  it('refuses scenes with digits or things that carry writing', () => {
    expect(sceneProblem('A whisk resting in smooth pale batter in a plain bowl')).toBeNull();
    expect(sceneProblem('A bowl with 3 eggs')).toContain('digits');
    expect(sceneProblem('A bag of flour with a label')).toContain('label');
    expect(sceneProblem('A bowl next to a kitchen timer')).toContain('timer');
    expect(cleanScene('A bowl of "batter" <b>\nwith eggs.')).toBe('A bowl of batter b with eggs');
  });

  it('asks for a square image as a form', () => {
    const form = imageRequestForm('batter');
    expect([form.get('prompt'), form.get('width'), form.get('height')]).toEqual([
      'batter',
      '768',
      '768',
    ]);
  });

  it('knows the file type from the data', () => {
    expect([imageTypeOf('iVBORw0'), imageTypeOf('UklGRg'), imageTypeOf('/9j/4A')]).toEqual([
      'image/png',
      'image/webp',
      'image/jpeg',
    ]);
  });

  const SCENE = '{"scene": "Golden bacon cubes sizzling in a plain steel pan"}';
  const STEP = { title: 'Carbonara', step: 'Step 1: Fry 150 g bacon for 5 minutes.' };
  const image = 'A'.repeat(200);
  /** Answers in order: the scene first, then one check per image. */
  const model = (...answers: string[]) => jest.fn(async () => answers.shift() ?? '');

  it('sends the described scene, never the words of the step', async () => {
    const generate = jest.fn(async (_prompt: string) => image);
    const result = await illustrateStep(STEP, generate, model(SCENE, '{"writing": false}'));
    expect(result.ok && result.illustration.image).toEqual({
      mediaType: 'image/jpeg',
      data: image,
    });
    expect(generate.mock.calls[0]?.[0]).toContain('Golden bacon cubes sizzling');
    expect(generate.mock.calls[0]?.[0]).not.toMatch(/Step|150|minutes/);
  });

  it('throws an image with writing away and makes a new one', async () => {
    const generate = jest.fn(async (_prompt: string) => image);
    const result = await illustrateStep(
      STEP,
      generate,
      model(SCENE, '{"writing": true}', '{"writing": false}'),
    );
    expect(result.ok).toBe(true);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('shows nothing when every image had writing or could not be checked', async () => {
    const generate = jest.fn(async (_prompt: string) => image);
    const yes = '{"writing": true}';
    expect(await illustrateStep(STEP, generate, model(SCENE, yes, yes, yes, yes))).toEqual({
      ok: false,
      reason: 'writing',
    });
    expect(generate).toHaveBeenCalledTimes(MAX_IMAGE_ATTEMPTS);
    expect(await illustrateStep(STEP, generate, model(SCENE, 'hm', 'hm'))).toEqual({
      ok: false,
      reason: 'model_error',
    });
  });

  it('reports a broken image and lets an exhausted allowance through', async () => {
    const bad = await illustrateStep(STEP, async () => 'short', model(SCENE));
    expect(bad).toEqual({ ok: false, reason: 'model_error' });
    await expect(
      illustrateStep(
        STEP,
        async () => {
          throw providerFailure(429);
        },
        model(SCENE),
      ),
    ).rejects.toThrow(ProviderError);
  });
});

describe('drawing day cap', () => {
  const at = Date.now();
  const earlier = new Date(at - 2 * 60 * 60 * 1000).toISOString();

  it('refuses a drawing past 120 units a day (40 images) but not a text call', () => {
    const rows = Array.from({ length: 40 }, () => ({
      cost: 3,
      createdAt: earlier,
      mode: 'illustrate',
    }));
    expect(checkQuota(rows, 'illustrate', at)).toEqual({ ok: false, window: 'day' });
    expect(checkQuota(rows, 'enrich', at)).toEqual({ ok: true, cost: 3 });
  });
});
