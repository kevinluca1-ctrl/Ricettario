import { asc, eq, sql } from 'drizzle-orm';

import type { DietInput, DietRule } from '@/features/diets/classifyDiets';
import {
  dietDefinitions,
  ingredientNutrition,
  ingredients,
  recipeIngredients,
} from '../schema/tables';
import type { AppDb } from '../types';

export type DietDefinitionRow = typeof dietDefinitions.$inferSelect;

/** A recipe's ingredient lines with what the nutrition and diet engines need. */
export function getRecipeNutritionInputs(db: AppDb, recipeId: string): DietInput[] {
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
      dietFlags: ingredients.dietFlags,
      allergens: ingredients.allergens,
      category: ingredients.category,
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
      dietFlags: row.ingredientId ? row.dietFlags : null,
      allergens: row.ingredientId ? row.allergens : null,
      category: row.ingredientId ? row.category : null,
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

/** Diet rules in their seed order. */
export function listDietDefinitions(
  db: AppDb,
): (DietRule & { names: DietDefinitionRow['names'] })[] {
  return db
    .select()
    .from(dietDefinitions)
    .orderBy(sql`rowid`)
    .all()
    .map((row) => ({
      id: row.id,
      names: row.names,
      excludedFlags: row.excludedFlags,
      thresholds: row.thresholds as DietRule['thresholds'],
    }));
}
