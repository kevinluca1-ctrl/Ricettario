/** @jest-environment node */
import { computeNutrition } from '@/features/nutrition/computeNutrition';
import { getRecipeNutritionInputs } from '../repositories/nutrition';
import { createRecipe } from '../repositories/recipes';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';

it('reads linked ingredients with their data and keeps free-text lines', async () => {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(db, {
    title: 'Pesto',
    servingsBase: 4,
    ingredients: [
      { rawText: 'Basilikum', ingredientId: 'basil', quantity: 50, unit: 'g' },
      { rawText: 'Olivenöl', ingredientId: 'olive_oil', quantity: 6, unit: 'tbsp' },
      { rawText: 'Knoblauch', ingredientId: 'garlic', quantity: 2, unit: 'clove' },
      { rawText: 'Nonnas Geheimzutat', quantity: 1, unit: 'pinch' },
    ],
  });
  const inputs = getRecipeNutritionInputs(db, id);
  expect(inputs.map((i) => i.rawText)).toEqual([
    'Basilikum',
    'Olivenöl',
    'Knoblauch',
    'Nonnas Geheimzutat',
  ]);
  expect(inputs[1]?.ingredient?.densityGPerMl).toBe(0.92);
  expect(inputs[2]?.ingredient).toMatchObject({ avgUnitWeightG: 5, defaultUnit: 'clove' });
  expect(inputs[3]?.ingredient).toBeNull();

  const result = computeNutrition(inputs, 4);
  expect(result).toMatchObject({ counted: 4, withData: 3 });
  expect(result.missing).toEqual([{ rawText: 'Nonnas Geheimzutat', reason: 'notLinked' }]);
});
