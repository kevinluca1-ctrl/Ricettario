// Nutrition and diet facts stored per recipe, so lists and filters read them with SQL
// instead of running the engines for every recipe (docs/ENGINEERING.md 4 A).
// The engines stay the only source of the numbers; these rows are a cache of their output.
import { and, asc, eq, inArray } from 'drizzle-orm';

import { classifyDiets, type DietInput } from '@/features/diets/classifyDiets';
import { computeNutrition } from '@/features/nutrition/computeNutrition';
import { SEED_VERSION } from '../seed';
import {
  appMeta,
  recipeDiets,
  recipeIngredients,
  recipeNutrition,
  recipes,
} from '../schema/tables';
import type { AppDb } from '../types';
import { listDietDefinitions, nutritionInputsQuery, toNutritionInput } from './nutrition';

/** Bump when the engines change in a way that alters stored results. */
export const DERIVED_VERSION = 1;
const DERIVED_VERSION_KEY = 'derived_version';
const CHUNK = 200;

/** Engine version and seed version the stored facts were computed with. */
function currentStamp(): string {
  return `${DERIVED_VERSION}.${SEED_VERSION}`;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/**
 * Recomputes and stores nutrition and diet status of the given recipes. Diet rows the
 * user overrode stay as they are. Call it in the same transaction as the write that
 * changed the recipe.
 */
export function refreshRecipeFacts(db: AppDb, recipeIds: readonly string[]): void {
  if (recipeIds.length === 0) return;
  const rules = listDietDefinitions(db);
  const now = Date.now();
  for (const ids of chunks(recipeIds, CHUNK)) {
    const servingsById = new Map(
      db
        .select({ id: recipes.id, servings: recipes.servingsBase })
        .from(recipes)
        .where(inArray(recipes.id, ids))
        .all()
        .map((row) => [row.id, row.servings]),
    );
    const inputsById = new Map<string, DietInput[]>();
    for (const row of nutritionInputsQuery(db)
      .where(inArray(recipeIngredients.recipeId, ids))
      .orderBy(asc(recipeIngredients.recipeId), asc(recipeIngredients.orderIndex))
      .all()) {
      const list = inputsById.get(row.recipeId) ?? [];
      list.push(toNutritionInput(row));
      inputsById.set(row.recipeId, list);
    }

    db.delete(recipeDiets)
      .where(and(inArray(recipeDiets.recipeId, ids), eq(recipeDiets.userOverride, false)))
      .run();
    for (const [id, servings] of servingsById) {
      const inputs = inputsById.get(id) ?? [];
      const nutrition = computeNutrition(inputs, servings);
      db.insert(recipeNutrition)
        .values({
          recipeId: id,
          perPortion: nutrition.perPortion,
          perRecipe: nutrition.perRecipe,
          completeness: nutrition.completeness,
          computedAt: now,
        })
        .onConflictDoUpdate({
          target: recipeNutrition.recipeId,
          set: {
            perPortion: nutrition.perPortion,
            perRecipe: nutrition.perRecipe,
            completeness: nutrition.completeness,
            computedAt: now,
          },
        })
        .run();
      const diets = classifyDiets(rules, inputs, servings);
      if (diets.length === 0) continue;
      db.insert(recipeDiets)
        .values(
          diets.map((diet) => ({
            recipeId: id,
            dietId: diet.dietId,
            status: diet.status,
            // Kinds only: the detail screen computes full reasons live for the chosen servings.
            reasons: [...new Set(diet.reasons.map((reason) => reason.kind))],
          })),
        )
        .onConflictDoNothing()
        .run();
    }
  }
}

/** Recomputes the facts of every recipe, e.g. after a restore or new seed data. */
export function rebuildAllRecipeFacts(db: AppDb): void {
  const ids = db
    .select({ id: recipes.id })
    .from(recipes)
    .all()
    .map((row) => row.id);
  refreshRecipeFacts(db, ids);
  db.insert(appMeta)
    .values({ key: DERIVED_VERSION_KEY, value: currentStamp() })
    .onConflictDoUpdate({ target: appMeta.key, set: { value: currentStamp() } })
    .run();
}

/**
 * Rebuilds all facts once when they were computed with older engines or older seed
 * data (ingredients, nutrition values, diet rules), or never. Returns whether it ran.
 */
export function ensureRecipeFacts(db: AppDb): boolean {
  const stored = db
    .select({ value: appMeta.value })
    .from(appMeta)
    .where(eq(appMeta.key, DERIVED_VERSION_KEY))
    .get();
  if (stored?.value === currentStamp()) return false;
  db.transaction((tx) => rebuildAllRecipeFacts(tx));
  return true;
}
