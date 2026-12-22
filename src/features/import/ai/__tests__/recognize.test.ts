/** @jest-environment node */
import { handleMode } from '../modes';
import {
  recognitionSchema,
  recognizeDish,
  recognizeRequestSchema,
  recognizeSystemPrompt,
} from '../recognize';

const request = recognizeRequestSchema.parse({
  image: { mediaType: 'image/jpeg', data: 'AAAA' },
  uiLanguage: 'it',
});
const good = {
  candidates: [
    { name: 'Lasagne', confidence: 'high', why: 'Layers and ragu' },
    { name: 'Pasticcio', confidence: 'low' },
  ],
  likelyIngredients: ['Pasta sheets', 'Minced beef', 'Béchamel'],
  questions: [{ id: 'oven', question: 'Baked?', options: ['Yes', 'No'] }],
};

describe('dish recognition', () => {
  it('asks only for real doubts and forbids certainty claims', () => {
    const prompt = recognizeSystemPrompt('it');
    expect(prompt).toContain('Italian');
    expect(prompt).toContain('If the top candidate is clear, return no questions');
    expect(prompt).toContain('never claim certainty');
  });

  it('sends the photo as an image block and returns the checked candidates', async () => {
    let content: unknown;
    const result = await recognizeDish(request, async (_system, messages) => {
      content = messages[0]?.content;
      return JSON.stringify(good);
    });
    expect(result.ok && result.recognition.candidates).toHaveLength(2);
    expect(JSON.stringify(content)).toContain('"type":"image"');
  });

  it('limits to three candidates and three questions', () => {
    const many = {
      ...good,
      candidates: [1, 2, 3, 4].map((n) => ({ name: `d${n}`, confidence: 'low' })),
    };
    expect(recognitionSchema.safeParse(many).success).toBe(false);
    expect(
      recognitionSchema.safeParse({
        ...good,
        questions: [{ id: 'a', question: 'q', options: ['only'] }],
      }).success,
    ).toBe(false);
  });

  it('says when the photo is no dish', async () => {
    expect(await recognizeDish(request, async () => '{"notFood": true}')).toEqual({
      ok: false,
      reason: 'not_a_dish',
    });
  });

  it('is served by the mode handler, 400 for a missing photo', async () => {
    expect(
      (await handleMode({ mode: 'recognize', ...request }, async () => JSON.stringify(good)))
        ?.status,
    ).toBe(200);
    expect(await handleMode({ mode: 'recognize' }, async () => '{}')).toMatchObject({
      status: 400,
    });
  });
});
