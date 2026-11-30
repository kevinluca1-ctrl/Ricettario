import { asc, eq } from 'drizzle-orm';

import type { NutritionInput } from '@/features/nutrition/computeNutrition';
import { ingredientNutrition, ingredients, recipeIngredients } from '../schema/tables';
import type { AppDb } from '../types';

/** A recipe's ingredient lines with what the nutrition engine needs. */
export function getRecipeNutritionInputs(db: AppDb, recipeId: string): NutritionInput[] {
  return db
    .select({
      rawText: recipeIngredients.rawText,
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      optional: recipeIngredients.optional,
      ingredientId: ingredients.id,
      densityGPerMl: ingredients.densityGPerMl,
      avgUnitWeightG: ingredients.avgUnitWeightG,
      defaultUnit: ingredients.defaultUnit,
      nutritionId: ingredientNutrition.ingredientId,
      kcal: ingredientNutrition.kcal,
      proteinG: ingredientNutrition.proteinG,
      fatG: ingredientNutrition.fatG,
      satFatG: ingredientNutrition.satFatG,
      carbsG: ingredientNutrition.carbsG,
      sugarG: ingredientNutrition.sugarG,
      fiberG: ingredientNutrition.fiberG,
      saltG: ingredientNutrition.saltG,
    })
    .from(recipeIngredients)
    .leftJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
    .leftJoin(
      ingredientNutrition,
      eq(ingredientNutrition.ingredientId, recipeIngredients.ingredientId),
    )
    .where(eq(recipeIngredients.recipeId, recipeId))
    .orderBy(asc(recipeIngredients.orderIndex))
    .all()
    .map((row) => ({
      rawText: row.rawText,
      quantity: row.quantity,
      unit: row.unit,
      optional: row.optional,
      ingredient: row.ingredientId
        ? {
            densityGPerMl: row.densityGPerMl,
            avgUnitWeightG: row.avgUnitWeightG,
            defaultUnit: row.defaultUnit,
          }
        : null,
      nutrition: row.nutritionId
        ? {
            kcal: row.kcal,
            proteinG: row.proteinG,
            fatG: row.fatG,
            satFatG: row.satFatG,
            carbsG: row.carbsG,
            sugarG: row.sugarG,
            fiberG: row.fiberG,
            saltG: row.saltG,
          }
        : null,
    }));
}
