import { eq, sql } from 'drizzle-orm';

import { migrateRecipeTermsToIds } from '../repositories/terms';
import { appMeta, ingredients, terms } from '../schema/tables';
import type { AppDb } from '../types';
import { INGREDIENT_SEED } from './ingredients';
import { TERM_SEED } from './terms';

/**
 * Bump when seed data changes. Seeded rows are upserted, so updates reach
 * existing installs; rows the user created are never touched.
 */
export const SEED_VERSION = 2;
const SEED_VERSION_KEY = 'seed_version';
const CHUNK = 50;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

export function readSeedVersion(db: AppDb): number {
  const row = db.select().from(appMeta).where(eq(appMeta.key, SEED_VERSION_KEY)).get();
  return row ? Number(row.value) : 0;
}

/** Loads or updates the seed data if needed. Returns true when something was written. */
export function runSeed(db: AppDb): boolean {
  if (readSeedVersion(db) >= SEED_VERSION) return false;

  db.transaction((tx) => {
    for (const chunk of chunks(INGREDIENT_SEED, CHUNK)) {
      tx.insert(ingredients)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: ingredients.id,
          set: {
            names: sql`excluded.names`,
            category: sql`excluded.category`,
            defaultUnit: sql`excluded.default_unit`,
          },
        })
        .run();
    }
    for (const chunk of chunks(TERM_SEED, CHUNK)) {
      tx.insert(terms)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: terms.id,
          set: {
            kind: sql`excluded.kind`,
            group: sql`excluded."group"`,
            names: sql`excluded.names`,
            sortOrder: sql`excluded.sort_order`,
            isSeeded: true,
          },
        })
        .run();
    }
    // Version 2 introduced the term library: convert older free-text values.
    migrateRecipeTermsToIds(tx);
    tx.insert(appMeta)
      .values({ key: SEED_VERSION_KEY, value: String(SEED_VERSION) })
      .onConflictDoUpdate({ target: appMeta.key, set: { value: String(SEED_VERSION) } })
      .run();
  });
  return true;
}
