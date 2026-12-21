// What the user taught the app about names of foods, and the resolver that uses it.
import {
  createFoodResolver,
  type FoodResolver,
  type LearnedSpellings,
} from '@/features/ingredients/resolveFood';
import { normalizeName } from '@/features/suggestions/match';

import { ingredientSpellings } from '../schema/tables';
import type { AppDb } from '../types';
import { listIngredients } from './ingredients';

export function listSpellings(db: AppDb): LearnedSpellings {
  return new Map(
    db
      .select()
      .from(ingredientSpellings)
      .all()
      .map((row) => [row.key, row.ingredientId]),
  );
}

/** Remembers that this name means this food. The last answer counts. */
export function learnSpelling(
  db: Pick<AppDb, 'insert'>,
  name: string,
  ingredientId: string,
  now = Date.now(),
): void {
  const key = normalizeName(name);
  if (key.length < 2) return;
  db.insert(ingredientSpellings)
    .values({ key, ingredientId, learnedAt: now })
    .onConflictDoUpdate({
      target: ingredientSpellings.key,
      set: { ingredientId, learnedAt: now },
    })
    .run();
}

export function foodResolver(db: AppDb): FoodResolver {
  return createFoodResolver(listIngredients(db), listSpellings(db));
}
