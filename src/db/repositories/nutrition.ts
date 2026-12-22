import { asc, eq, inArray, sql } from 'drizzle-orm';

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
      isSeeded: ingredients.isSeeded,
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
  // Nobody has said what is in an ingredient of the user's own: unknown, never "contains nothing".
  const known = linked && row.isSeeded === true;
  return {
    rawText: row.rawText,
    quantity: row.quantity,
    unit: row.unit,
    optional: row.optional,
    includeInNutrition: row.includeInNutrition,
    dietFlags: known ? row.dietFlags : null,
    allergens: known ? row.allergens : null,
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

export type LineForInput = {
  ingredientId: string | null;
  rawText: string;
  quantity: number | null;
  unit: string | null;
  optional: boolean;
  includeInNutrition?: boolean;
};

/**
 * The same engine input as a saved recipe's lines, for lines that are not saved yet (e.g. a
 * diet variant being previewed). Unlinked lines get no ingredient data, as in a saved recipe.
 */
export function lineNutritionInputs(db: AppDb, lines: readonly LineForInput[]): DietInput[] {
  const ids = [...new Set(lines.flatMap((line) => (line.ingredientId ? [line.ingredientId] : [])))];
  const rows =
    ids.length === 0
      ? []
      : db
          .select({
            ingredientId: ingredients.id,
            isSeeded: ingredients.isSeeded,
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
          .from(ingredients)
          .leftJoin(ingredientNutrition, eq(ingredientNutrition.ingredientId, ingredients.id))
          .where(inArray(ingredients.id, ids))
          .all();
  const byId = new Map(rows.map((row) => [row.ingredientId, row]));
  return lines.map((line) => {
    const data = line.ingredientId ? byId.get(line.ingredientId) : undefined;
    return toNutritionInput({
      recipeId: '',
      rawText: line.rawText,
      quantity: line.quantity,
      unit: line.unit,
      optional: line.optional,
      includeInNutrition: line.includeInNutrition ?? false,
      ingredientId: data?.ingredientId ?? null,
      isSeeded: data?.isSeeded ?? null,
      densityGPerMl: data?.densityGPerMl ?? null,
      avgUnitWeightG: data?.avgUnitWeightG ?? null,
      defaultUnit: data?.defaultUnit ?? null,
      dietFlags: data?.dietFlags ?? null,
      allergens: data?.allergens ?? null,
      category: data?.category ?? null,
      nutritionId: data?.nutritionId ?? null,
      kcal: data?.kcal ?? null,
      proteinG: data?.proteinG ?? null,
      fatG: data?.fatG ?? null,
      satFatG: data?.satFatG ?? null,
      carbsG: data?.carbsG ?? null,
      sugarG: data?.sugarG ?? null,
      fiberG: data?.fiberG ?? null,
      saltG: data?.saltG ?? null,
    });
  });
}
