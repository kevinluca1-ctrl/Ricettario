import { DIET_SEED } from '@/db/seed/diets';
import { INGREDIENT_SEED } from '@/db/seed/ingredients';
import { NUTRITION_SEED } from '@/db/seed/nutrition';
import { classifyDiets, recipeAllergens, type DietInput, type DietResult } from '../classifyDiets';

const ingredients = new Map(INGREDIENT_SEED.map((row) => [row.id, row]));
const nutrition = new Map(NUTRITION_SEED.map((row) => [row.ingredientId, row]));

function item(
  id: string,
  quantity: number | null,
  unit: string | null,
  extra: Partial<DietInput> = {},
): DietInput {
  const ingredient = ingredients.get(id);
  if (!ingredient) throw new Error(`unknown ${id}`);
  return {
    rawText: id,
    quantity,
    unit,
    optional: false,
    ingredient,
    nutrition: nutrition.get(id) ?? null,
    dietFlags: ingredient.dietFlags,
    allergens: ingredient.allergens,
    category: ingredient.category,
    ...extra,
  };
}
const unlinked = (rawText: string): DietInput => ({
  rawText,
  quantity: 1,
  unit: 'pc',
  optional: false,
  ingredient: null,
  nutrition: null,
  dietFlags: null,
  allergens: null,
  category: null,
});

function classify(items: DietInput[], servings = 4): Record<string, DietResult> {
  return Object.fromEntries(classifyDiets(DIET_SEED, items, servings).map((r) => [r.dietId, r]));
}

const carbonara = [
  item('spaghetti', 400, 'g'),
  item('guanciale', 150, 'g'),
  item('egg_yolk', 4, 'pc'),
  item('pecorino_romano', 60, 'g'),
  item('black_pepper', null, 'to_taste'),
];
const tomatoSalad = [
  item('tomato', 600, 'g'),
  item('red_onion', 1, 'pc'),
  item('extra_virgin_olive_oil', 3, 'tbsp'),
  item('basil', 10, 'leaf'),
  item('salt', 1, 'pinch'),
];
const steak = [
  item('beef_steak', 800, 'g'),
  item('butter', 40, 'g'),
  item('salt', 1, 'tsp'),
  item('rosemary', 2, 'sprig'),
];
const honeyYogurt = [
  item('greek_yogurt', 500, 'g'),
  item('honey', 4, 'tbsp'),
  item('walnuts', 60, 'g'),
];
const pescePasta = [
  item('linguine', 400, 'g'),
  item('clams', 1000, 'g'),
  item('garlic', 2, 'clove'),
  item('white_wine', 100, 'ml'),
];

describe('classifyDiets', () => {
  it('carbonara is not vegetarian because of guanciale', () => {
    const r = classify(carbonara);
    expect(r.vegetarian?.status).toBe('not_compliant');
    expect(r.vegetarian?.reasons).toEqual([
      { kind: 'contains', ingredient: 'guanciale', flag: 'meat' },
    ]);
  });

  it('carbonara is not vegan, gluten-free, keto or low carb', () => {
    const r = classify(carbonara);
    for (const diet of ['vegan', 'pescatarian', 'gluten_free', 'keto', 'low_carb']) {
      expect(r[diet]?.status).toBe('not_compliant');
    }
  });

  it('carbonara is lactose-free because pecorino is aged', () => {
    expect(classify(carbonara).lactose_free?.status).toBe('compliant');
  });

  it('honey makes a dish not vegan, but it stays vegetarian', () => {
    const r = classify(honeyYogurt);
    expect(r.vegan?.reasons).toEqual(
      expect.arrayContaining([{ kind: 'contains', ingredient: 'honey', flag: 'animal_origin' }]),
    );
    expect(r.vegetarian?.status).toBe('compliant');
  });

  it('honey counts as added sugar', () => {
    const r = classify(honeyYogurt);
    expect(r.sugar_free?.reasons).toEqual(
      expect.arrayContaining([{ kind: 'contains', ingredient: 'honey', flag: 'added_sugar' }]),
    );
  });

  it('a tomato salad is vegan, gluten-free, lactose-free and low in sugar', () => {
    const r = classify(tomatoSalad);
    for (const diet of [
      'vegan',
      'vegetarian',
      'pescatarian',
      'gluten_free',
      'lactose_free',
      'low_sugar',
      'low_carb',
    ]) {
      expect([diet, r[diet]?.status]).toEqual([diet, 'compliant']);
    }
  });

  it('a tomato salad is not sugar-free: tomatoes have natural sugar', () => {
    const r = classify(tomatoSalad);
    expect(r.sugar_free?.status).toBe('not_compliant');
    expect(r.sugar_free?.reasons[0]).toMatchObject({
      kind: 'metric',
      metric: 'sugarPer100g',
      bound: 'max',
    });
  });

  it('a steak with butter is carnivore, keto and high protein', () => {
    const r = classify(steak);
    expect(r.carnivore?.status).toBe('compliant');
    expect(r.keto?.status).toBe('compliant');
    expect(r.high_protein?.status).toBe('compliant');
    expect(r.vegetarian?.status).toBe('not_compliant');
  });

  it('a tomato salad is not carnivore', () => {
    expect(classify(tomatoSalad).carnivore?.reasons[0]).toMatchObject({
      metric: 'animalWeightPct',
      bound: 'min',
    });
  });

  it('pasta with clams is pescatarian but not vegetarian', () => {
    const r = classify(pescePasta);
    expect(r.pescatarian?.status).toBe('compliant');
    expect(r.vegetarian?.reasons).toEqual([
      { kind: 'contains', ingredient: 'clams', flag: 'fish' },
    ]);
  });

  it('explains keto with the carbs per portion', () => {
    const reason = classify(carbonara).keto?.reasons[0];
    expect(reason).toMatchObject({ kind: 'metric', metric: 'carbsG', bound: 'max', limit: 10 });
    expect(reason && 'value' in reason ? reason.value : 0).toBeGreaterThan(60);
  });

  it('is unknown, not compliant, when an ingredient is not linked', () => {
    const r = classify([...tomatoSalad, unlinked('Nonnas Würzmischung')]);
    expect(r.vegan).toEqual({
      dietId: 'vegan',
      status: 'unknown',
      reasons: [{ kind: 'unknownIngredients', ingredients: ['Nonnas Würzmischung'] }],
    });
  });

  it('still says not compliant when an unlinked ingredient sits next to a known offender', () => {
    expect(classify([...carbonara, unlinked('Something')]).vegetarian?.status).toBe(
      'not_compliant',
    );
  });

  it('does not trust thresholds when too much nutrition data is missing', () => {
    const r = classify([item('tomato', 100, 'g'), unlinked('a'), unlinked('b')]);
    expect(r.low_carb).toMatchObject({ status: 'unknown', reasons: [{ kind: 'incompleteData' }] });
  });

  it('ignores optional and "to taste" ingredients', () => {
    const r = classify([...tomatoSalad, item('anchovy_fillet', 4, 'pc', { optional: true })]);
    expect(r.vegan?.status).toBe('compliant');
  });

  it('counts an optional ingredient for diets once it is included in nutrition', () => {
    const r = classify([
      ...tomatoSalad,
      item('anchovy_fillet', 4, 'pc', { optional: true, includeInNutrition: true }),
    ]);
    expect(r.vegan?.status).toBe('not_compliant');
  });

  it('treats an empty recipe as unknown', () => {
    expect(classify([]).vegan?.status).toBe('unknown');
  });

  it('gives the same verdict for any number of servings', () => {
    for (const servings of [1, 2, 4, 8]) {
      const r = classify(carbonara, servings);
      expect(r.vegetarian?.status).toBe('not_compliant');
      expect(r.lactose_free?.status).toBe('compliant');
    }
  });

  it('reads thresholds from data, so they can be changed', () => {
    const lenient = DIET_SEED.map((rule) =>
      rule.id === 'keto' ? { ...rule, thresholds: { carbsG: { max: 500 } } } : rule,
    );
    const r = Object.fromEntries(classifyDiets(lenient, carbonara, 4).map((x) => [x.dietId, x]));
    expect(r.keto?.status).toBe('compliant');
  });
});

describe('recipeAllergens', () => {
  it('collects the EU allergens of a carbonara', () => {
    expect(recipeAllergens(carbonara).allergens.sort()).toEqual(['eggs', 'gluten', 'milk']);
  });

  it('lists shellfish and sulphites for pasta with clams', () => {
    expect(recipeAllergens(pescePasta).allergens.sort()).toEqual([
      'gluten',
      'molluscs',
      'sulphites',
    ]);
  });

  it('warns when an unlinked ingredient could hide an allergen', () => {
    expect(recipeAllergens([...tomatoSalad, unlinked('x')])).toEqual({
      allergens: [],
      unknown: true,
    });
    expect(recipeAllergens(tomatoSalad).unknown).toBe(false);
  });
});

describe('diet seed', () => {
  it('ships the eleven diets from the plan with valid ids', () => {
    expect(DIET_SEED.map((d) => d.id)).toEqual([
      'vegetarian',
      'vegan',
      'pescatarian',
      'carnivore',
      'keto',
      'low_carb',
      'sugar_free',
      'low_sugar',
      'gluten_free',
      'lactose_free',
      'high_protein',
    ]);
    for (const diet of DIET_SEED)
      expect(diet.names.de && diet.names.en && diet.names.it).toBeTruthy();
  });
});
