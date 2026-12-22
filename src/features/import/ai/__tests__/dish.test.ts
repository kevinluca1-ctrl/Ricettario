/** @jest-environment node */
import { dishSuggestionSchema, suggestDish } from '../dish';
import type { CallModel } from '../extract';

const GOOD = {
  names: { de: 'Crème brûlée', en: 'Crème brûlée', it: 'Crème brûlée', local: 'Crème brûlée' },
  cuisine: 'French',
  course: 'Dessert',
  difficulty: 'medium',
  prepMin: 20,
  cookMin: 45,
  origin: { placeName: 'France', countryCode: 'FR' },
  themes: [],
  confidence: 'high',
};

describe('AI dish suggestion', () => {
  it('returns the suggestion with prompt version and model', async () => {
    const call: CallModel = async () => '```json\n' + JSON.stringify(GOOD) + '\n```';
    const result = await suggestDish({ name: 'creme brulee', uiLanguage: 'en' }, call);
    expect(result.ok && result.dish.origin).toEqual({ placeName: 'France', countryCode: 'FR' });
    expect(result.ok && result.promptVersion).toBe('dish-1');
  });

  it('fills missing fields with null or nothing, and ignores extra fields', () => {
    const parsed = dishSuggestionSchema.parse({ cuisine: 'Sardinian', extra: 1 });
    expect(parsed).toMatchObject({
      names: {},
      cuisine: 'Sardinian',
      course: null,
      difficulty: null,
      prepMin: null,
      origin: null,
      themes: [],
      confidence: 'low',
    });
  });

  it('refuses amounts outside a day and unknown difficulty values', () => {
    expect(dishSuggestionSchema.safeParse({ prepMin: 5000 }).success).toBe(false);
    expect(dishSuggestionSchema.safeParse({ difficulty: 'impossible' }).success).toBe(false);
  });

  it('says when the text is not a dish', async () => {
    const call: CallModel = async () => '{"notADish": true}';
    expect(await suggestDish({ name: 'asdf qwer', uiLanguage: 'en' }, call)).toEqual({
      ok: false,
      reason: 'not_a_dish',
    });
  });

  it('retries once with the problem list, then gives up', async () => {
    const bad = '{"difficulty": "impossible"}';
    const call = jest.fn<ReturnType<CallModel>, Parameters<CallModel>>();
    call.mockResolvedValueOnce(bad).mockResolvedValueOnce(JSON.stringify(GOOD));
    const ok = await suggestDish({ name: 'tiramisu', uiLanguage: 'it' }, call);
    expect(ok.ok).toBe(true);
    expect(call.mock.calls[1]?.[1][2]?.content).toContain('difficulty');
    const never: CallModel = async () => 'no json at all';
    expect(await suggestDish({ name: 'tiramisu', uiLanguage: 'it' }, never)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('reports model failures and refuses a too short name without calling the model', async () => {
    const down: CallModel = async () => {
      throw new Error('503');
    };
    expect(await suggestDish({ name: 'tiramisu', uiLanguage: 'it' }, down)).toEqual({
      ok: false,
      reason: 'model_error',
    });
    const call = jest.fn();
    expect(await suggestDish({ name: ' a ', uiLanguage: 'it' }, call)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(call).not.toHaveBeenCalled();
  });
});
