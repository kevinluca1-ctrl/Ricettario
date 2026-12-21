/** @jest-environment node */
import {
  imageIsCreativeCommons,
  mealResponseSchema,
  mealSteps,
  mealToDraft,
  mealUrl,
  summaryOf,
} from '../mealDb';

// Shape of a TheMealDB answer (own short sample, not copied from the site).
const RESPONSE = {
  meals: [
    {
      idMeal: '52000',
      strMeal: 'Sample Carbonara',
      strCategory: 'Pasta',
      strArea: 'Italian',
      strInstructions:
        'STEP 1\r\nBoil the spaghetti in salted water for 10 minutes.\r\n\r\nSTEP 2\r\nFry the bacon until crisp. Whisk eggs with cheese.\r\n3. Mix everything off the heat.',
      strMealThumb: 'https://www.themealdb.com/images/media/meals/sample.jpg',
      strTags: 'Pasta, Baking,Pasta',
      strSource: 'https://example.com/original',
      strCreativeCommonsConfirmed: 'Yes',
      strIngredient1: 'Spaghetti',
      strMeasure1: '400g',
      strIngredient2: 'Eggs',
      strMeasure2: '3 large',
      strIngredient3: 'Salt',
      strMeasure3: 'Pinch',
      strIngredient4: 'Olive Oil',
      strMeasure4: '2 tbsp',
      strIngredient5: '',
      strMeasure5: ' ',
      strIngredient6: null,
    },
  ],
};

function meal() {
  const parsed = mealResponseSchema.parse(RESPONSE);
  const first = parsed.meals?.[0];
  if (!first) throw new Error('no meal');
  return first;
}

describe('TheMealDB meals', () => {
  it('reads an answer, and "no results" as null', () => {
    expect(mealResponseSchema.parse({ meals: null }).meals).toBeNull();
    expect(mealResponseSchema.safeParse({ meals: [{ strMeal: 'x' }] }).success).toBe(false);
    expect(summaryOf(meal())).toEqual({
      id: '52000',
      name: 'Sample Carbonara',
      category: 'Pasta',
      area: 'Italian',
      thumb: 'https://www.themealdb.com/images/media/meals/sample.jpg',
    });
  });

  it('keeps only real courses from the category and the rest as a tag', () => {
    expect(mealToDraft({ ...meal(), strCategory: 'Dessert' })?.course).toBe('Dessert');
    const pork = mealToDraft({ ...meal(), strCategory: 'Pork', strTags: null });
    expect(pork?.course).toBeNull();
    expect(pork?.tags).toEqual(['Pork']);
  });

  it('turns the meal into a draft with the meal page as source', () => {
    const draft = mealToDraft(meal());
    expect(draft?.title.value).toBe('Sample Carbonara');
    expect(draft?.language).toBe('en');
    expect(draft?.cuisine).toBe('Italian');
    // "Pasta" is a kind of food, not a course: the course stays empty (the AI may fill it).
    expect(draft?.course).toBeNull();
    expect(draft?.tags).toEqual(['Pasta', 'Baking']);
    expect(draft?.source).toMatchObject({
      kind: 'themealdb',
      name: 'TheMealDB',
      url: 'https://www.themealdb.com/meal/52000',
    });
    // The user is never asked for servings by the source: the questionnaire does that.
    expect(draft?.servings.value).toBeNull();
  });

  it('reads amounts and units, keeps odd measures as a hint and rates them medium', () => {
    const rows = mealToDraft(meal())?.ingredients ?? [];
    expect(rows.map((row) => row.name)).toEqual(['Spaghetti', 'Eggs', 'Salt', 'Olive Oil']);
    expect(rows[0]).toMatchObject({ quantity: 400, unit: 'g', confidence: 'high' });
    expect(rows[1]).toMatchObject({ quantity: 3, preparation: 'large' });
    expect(rows[2]).toMatchObject({
      quantity: null,
      unitText: 'Pinch',
      confidence: 'medium',
    });
    expect(rows[3]).toMatchObject({ quantity: 2, unit: 'tbsp' });
  });

  it('makes one step per paragraph and finds times in them', () => {
    const steps = mealToDraft(meal())?.steps ?? [];
    expect(steps.map((step) => step.text)).toEqual([
      'Boil the spaghetti in salted water for 10 minutes.',
      'Fry the bacon until crisp. Whisk eggs with cheese.',
      'Mix everything off the heat.',
    ]);
    expect(steps[0]?.durationMin).toBe(10);
  });

  it('cuts one long paragraph into steps of a few sentences', () => {
    const sentence = 'Stir the pot gently and wait a little while longer. ';
    const steps = mealSteps(sentence.repeat(8));
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.every((step) => step.length > 40)).toBe(true);
    expect(mealSteps('')).toEqual([]);
  });

  it('keeps the photo only when TheMealDB flags it as Creative Commons', () => {
    expect(imageIsCreativeCommons(meal())).toBe(true);
    expect(mealToDraft(meal())?.imageUrl).toContain('sample.jpg');
    const plain = mealResponseSchema.parse({
      meals: [{ ...RESPONSE.meals[0], strCreativeCommonsConfirmed: 'No' }],
    }).meals?.[0];
    expect(plain && imageIsCreativeCommons(plain)).toBe(false);
    expect(plain && mealToDraft(plain)?.imageUrl).toBeNull();
  });

  it('gives no draft for a meal without ingredients and method, and encodes ids in the url', () => {
    const empty = mealResponseSchema.parse({
      meals: [{ idMeal: '1', strMeal: 'Empty' }],
    }).meals?.[0];
    expect(empty && mealToDraft(empty)).toBeNull();
    expect(mealUrl('a b')).toBe('https://www.themealdb.com/meal/a%20b');
  });
});
