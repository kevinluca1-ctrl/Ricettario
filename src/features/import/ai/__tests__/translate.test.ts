/** @jest-environment node */
import {
  checkTranslation,
  glossaryFrom,
  numbersIn,
  translateTexts,
  translateSystemPrompt,
} from '../translate';

const source = ['Speck in Streifen schneiden.', 'Bei 180 °C 25 Minuten backen.', 'Eier'];

describe('translation guard', () => {
  it('reads numbers the same in German and English notation', () => {
    expect(numbersIn('0,5 l Milch, 2-3 Min., 180 °C')).toEqual(['0.5', '2', '3', '180']);
    expect(numbersIn('0.5 l milk, 2-3 min, 180 °C')).toEqual(['0.5', '2', '3', '180']);
  });

  it('accepts an answer with the same number of texts and the same numbers', () => {
    const answer = ['Cut the bacon into strips.', 'Bake at 180 °C for 25 minutes.', 'Eggs'];
    expect(checkTranslation(source, answer)).toEqual({ ok: true, texts: answer });
  });

  it('rejects a wrong count, an empty text, or a changed number', () => {
    expect(checkTranslation(source, ['a', 'b']).ok).toBe(false);
    expect(checkTranslation(source, ['a', 'Bake at 180 °C for 25 minutes.', ' ']).ok).toBe(false);
    const changed = checkTranslation(source, ['x', 'Bake at 200 °C for 25 minutes.', 'y']);
    expect(changed).toEqual({ ok: false, error: expect.stringContaining('numbers') });
    expect(checkTranslation(source, 'nope').ok).toBe(false);
  });
});

describe('translating with the model', () => {
  const good = JSON.stringify([
    'Cut the bacon into strips.',
    'Bake at 180 °C for 25 minutes.',
    'Eggs',
  ]);

  it('returns the translated texts', async () => {
    const call = jest.fn(async (_system: string) => '```json\n' + good + '\n```');
    const result = await translateTexts({ texts: source, to: 'en' }, call);
    expect(result.ok && result.texts[2]).toBe('Eggs');
    expect(call.mock.calls[0]?.[0]).toBe(translateSystemPrompt('en'));
  });

  it('tells the model what known ingredients are called, and that they stay things', async () => {
    const call = jest.fn(async (_system: string) => '["powdered sugar for dusting"]');
    await translateTexts(
      {
        texts: ['zucchero a velo per spolverare'],
        to: 'en',
        glossary: [{ from: 'zucchero a velo', to: 'powdered sugar' }],
      },
      call,
    );
    const system = call.mock.calls[0]?.[0] ?? '';
    expect(system).toContain('"zucchero a velo" = "powdered sugar"');
    expect(system).toContain('An ingredient stays the name of a thing');
  });

  it('takes only short, complete pairs from a request', () => {
    expect(
      glossaryFrom([
        { from: 'burro', to: 'butter' },
        { from: 'burro' },
        { from: 'x'.repeat(200), to: 'y' },
        'burro',
        { from: ' ', to: 'z' },
      ]),
    ).toEqual([{ from: 'burro', to: 'butter' }]);
    expect(glossaryFrom('nope')).toEqual([]);
    expect(
      glossaryFrom(Array.from({ length: 200 }, (_, i) => ({ from: `a${i}`, to: `b${i}` }))),
    ).toHaveLength(80);
  });

  it('retries once when the first answer changes a number', async () => {
    const bad = JSON.stringify(['a', 'Bake at 200 °C for 25 minutes.', 'b']);
    const call = jest.fn().mockResolvedValueOnce(bad).mockResolvedValueOnce(good);
    const result = await translateTexts({ texts: source, to: 'en' }, call);
    expect(result.ok).toBe(true);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('gives up after two bad answers and reports model failures', async () => {
    const bad = jest.fn(async () => 'no json');
    expect(await translateTexts({ texts: source, to: 'en' }, bad)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const down = jest.fn(async () => {
      throw new Error('503');
    });
    expect(await translateTexts({ texts: source, to: 'en' }, down)).toEqual({
      ok: false,
      reason: 'model_error',
    });
  });

  it('refuses an empty or oversized request without calling the model', async () => {
    const call = jest.fn();
    expect(await translateTexts({ texts: [], to: 'en' }, call)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(call).not.toHaveBeenCalled();
  });
});
