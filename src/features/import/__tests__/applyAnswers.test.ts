/** @jest-environment node */
import { applyAnswers, emptyAnswers, questionsToAsk } from '../applyAnswers';
import type { MappedDraft } from '../mapDraft';

const mapped: MappedDraft = {
  recipe: {
    title: 'Brot',
    servingsBase: 4,
    ingredients: [
      { rawText: 'Mehl', quantity: 500, unit: 'g' },
      { rawText: 'Salz', quantity: 2, unit: 'tsp', ingredientId: 'salt' },
      { rawText: 'Fett für das Blech' },
    ],
    steps: [{ text: 'Backen.' }],
  },
  ingredients: [],
  questions: [
    {
      kind: 'reader',
      uncertainty: {
        id: 'range-1',
        field: 'ingredients.1.quantity',
        question: '2-3 TL Salz?',
        options: ['2', '3'],
        suggested: '2',
      },
    },
    { kind: 'ingredient', index: 0, name: 'Mehl', candidates: ['flour_405', 'flour_550'] },
    { kind: 'ingredient', index: 2, name: 'Fett für das Blech', candidates: [] },
    { kind: 'servings' },
    { kind: 'origin', placeName: 'Sardegna', placeId: 'it.sardegna' },
    { kind: 'origin', placeName: 'Atlantis', placeId: null },
    { kind: 'themes', themeIds: ['christmas'] },
  ],
  unplaced: { cuisine: null, course: null, tags: [] },
};

describe('answers to the import questions', () => {
  it('asks only where there is something to decide', () => {
    expect(questionsToAsk(mapped.questions).map((question) => question.kind)).toEqual([
      'reader',
      'ingredient',
      'servings',
      'origin',
      'themes',
    ]);
  });

  it('changes nothing without answers: no ingredient guessed, no origin, no themes', () => {
    const recipe = applyAnswers(mapped, emptyAnswers(mapped.questions));
    expect(recipe.servingsBase).toBe(4);
    expect(recipe.ingredients.map((row) => row.ingredientId)).toEqual([null, 'salt', null]);
    expect(recipe.ingredients[1]?.quantity).toBe(2);
    expect(recipe.origins).toEqual([]);
    expect(recipe.themeIds).toEqual([]);
  });

  it('applies ingredient, amount, servings, origin and themes', () => {
    const recipe = applyAnswers(mapped, {
      ingredients: { 0: 'flour_550' },
      reader: { 'range-1': '3' },
      servings: '6',
      origin: true,
      themeIds: ['christmas'],
    });
    expect(recipe.ingredients[0]?.ingredientId).toBe('flour_550');
    expect(recipe.ingredients[1]?.quantity).toBe(3);
    expect(recipe.servingsBase).toBe(6);
    expect(recipe.origins).toEqual([{ placeId: 'it.sardegna', role: 'primary' }]);
    expect(recipe.themeIds).toEqual(['christmas']);
  });

  it('ignores servings that are no number', () => {
    const answers = { ...emptyAnswers(mapped.questions), servings: 'viele' };
    expect(applyAnswers(mapped, answers).servingsBase).toBe(4);
  });
});
