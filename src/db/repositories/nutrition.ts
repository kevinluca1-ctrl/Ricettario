import { asc, eq, sql } from 'drizzle-orm';

import type { DietInput, DietRule } from '@/features/diets/classifyDiets';
import {
  dietDefinitions,
  ingredientNutrition,
  ingredients,
  recipeIngredients,
  recipes,
} from '../schema/tables';
import type { AppDb } from '../types';

export type DietDefinitionRow = typeof dietDefinitions.$inferSelect;

/** Ingredient lines joined with what the engines need; add `where` and `orderBy`. */
export function nutritionInputsQuery(db: AppDb) {
  return db
    .select({
      recipeId: recipeIngredients.recipeId,
      rawText: recipeIngredients.rawText,
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      optional: recipeIngredients.optional,
      includeInNutrition: recipeIngredients.includeInNutrition,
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
    );
}

type InputRow = ReturnType<ReturnType<typeof nutritionInputsQuery>['all']>[number];

export function toNutritionInput(row: InputRow): DietInput {
  const linked = row.ingredientId !== null;
  return {
    rawText: row.rawText,
    quantity: row.quantity,
    unit: row.unit,
    optional: row.optional,
    includeInNutrition: row.includeInNutrition,
    dietFlags: linked ? row.dietFlags : null,
    allergens: linked ? row.allergens : null,
    category: linked ? row.category : null,
    ingredient: linked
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
  };
}

/** A recipe's ingredient lines with what the nutrition and diet engines need. */
export function getRecipeNutritionInputs(db: AppDb, recipeId: string): DietInput[] {
  return nutritionInputsQuery(db)
    .where(eq(recipeIngredients.recipeId, recipeId))
    .orderBy(asc(recipeIngredients.orderIndex))
    .all()
    .map(toNutritionInput);
}

/** Inputs and servings of every recipe, for filtering the archive by facts. */
export function listAllNutritionInputs(
  db: AppDb,
): Map<string, { servings: number; inputs: DietInput[] }> {
  const result = new Map<string, { servings: number; inputs: DietInput[] }>();
  for (const recipe of db
    .select({ id: recipes.id, servings: recipes.servingsBase })
    .from(recipes)
    .all()) {
    result.set(recipe.id, { servings: recipe.servings, inputs: [] });
  }
  const rows = nutritionInputsQuery(db)
    .orderBy(asc(recipeIngredients.recipeId), asc(recipeIngredients.orderIndex))
    .all();
  for (const row of rows) result.get(row.recipeId)?.inputs.push(toNutritionInput(row));
  return result;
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
