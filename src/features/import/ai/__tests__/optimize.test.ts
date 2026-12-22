/** @jest-environment node */
import { handleMode } from '../modes';
import { optimizeMethod, optimizeRequestSchema, optimizeSystemPrompt } from '../optimize';

const request = optimizeRequestSchema.parse({
  title: 'Roast chicken',
  ingredients: ['1 chicken', '2 tbsp oil'],
  steps: [
    { text: 'Heat the oven to 200 C.', temperatureC: 200, durationMin: 15 },
    { text: 'Roast the chicken.', temperatureC: 200, durationMin: 60 },
    { text: 'Serve.' },
  ],
  uiLanguage: 'en',
});

const good = {
  steps: [
    {
      from: 1,
      text: 'Roast the chicken at 200 C until the core reaches 75 C.',
      temperatureC: 200,
      durationMin: 60,
      reason: 'Cooking to a core temperature is more reliable than time.',
    },
    {
      from: 0,
      text: 'Heat the oven to 200 C while the chicken dries.',
      temperatureC: 200,
      durationMin: 15,
      reason: 'Dry skin browns better.',
    },
    { from: 2, text: 'Rest 10 minutes, then serve.', reason: 'Resting lets the juices settle.' },
  ],
  summary: 'Core temperature and resting.',
};

describe('method optimizer', () => {
  it('forbids weakening food safety in the prompt', () => {
    expect(optimizeSystemPrompt('en')).toContain('at least 74 C');
    expect(optimizeSystemPrompt('de')).toContain('German');
  });

  it('returns a valid method with its reasons', async () => {
    const result = await optimizeMethod(request, async () => JSON.stringify(good));
    expect(result.ok && result.method.steps).toHaveLength(3);
  });

  it('retries once when the answer is unsafe, telling the model why', async () => {
    const unsafe = {
      ...good,
      steps: [
        {
          from: 1,
          text: 'Roast until the internal temperature is 60 C.',
          temperatureC: 200,
          durationMin: 60,
          reason: '',
        },
        good.steps[1],
        good.steps[2],
      ],
    };
    const prompts: string[] = [];
    let count = 0;
    const result = await optimizeMethod(request, async (_s, messages) => {
      prompts.push(String(messages[messages.length - 1]?.content));
      return JSON.stringify(count++ === 0 ? unsafe : good);
    });
    expect(result.ok).toBe(true);
    expect(prompts[1]).toContain('below the safe minimum 74 C');
  });

  it('gives up when the model stays unsafe or drops steps', async () => {
    const unsafe = {
      steps: [{ ...good.steps[0], text: 'Serve the chicken rare.' }, good.steps[1], good.steps[2]],
    };
    expect(await optimizeMethod(request, async () => JSON.stringify(unsafe))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const dropped = { steps: [good.steps[0]] };
    expect(await optimizeMethod(request, async () => JSON.stringify(dropped))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('is served by the mode handler', async () => {
    const ok = await handleMode({ mode: 'optimize', ...request }, async () => JSON.stringify(good));
    expect(ok?.status).toBe(200);
    expect(await handleMode({ mode: 'optimize', title: 'x' }, async () => '{}')).toMatchObject({
      status: 400,
    });
  });
});
