// Brings the database on the phone to the version this app needs (docs/adr/0036). The user does
// nothing and need not have made a backup: a copy is made first, every step is all or nothing,
// and afterwards every recipe has to be there and readable, or the copy comes back.
import { sql } from 'drizzle-orm';

import journal from './migrations/meta/_journal.json';
import { recipeIngredients, recipes, recipeSteps } from './schema/tables';
import { readSeedVersion, SEED_VERSION } from './seed';
import type { AppDb } from './types';

/** When the newest migration of this app was written; the database notes the last one it had. */
export const LAST_MIGRATION = Math.max(...journal.entries.map((entry) => entry.when));

/** A copy of the whole database, next to it on the phone. */
export type SafetyCopy = { save: () => void; restore: () => void };

export class UpgradeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UpgradeError';
  }
}

/** Tables with rows only the user can have made. They may grow in an update, never shrink. */
const OWN_TABLES = [
  'recipe_translations',
  'photos',
  'inventory_items',
  'shopping_items',
  'price_records',
  'trash_items',
  'top_recipes',
  'my_collections',
  'learn_cards',
] as const;

type Contents = {
  /** Recipe id -> title, number of ingredient lines, number of steps. */
  recipes: Map<string, { title: string; ingredients: number; steps: number }>;
  rows: Map<string, number>;
};

const tablesOf = (db: AppDb): Set<string> =>
  new Set(
    db
      .values<[string]>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`)
      .map(([name]) => name),
  );

function contentsOf(db: AppDb): Contents {
  const tables = tablesOf(db);
  const found = db.values<[string, string, number, number]>(sql`
    SELECT r.id, r.title,
      (SELECT count(*) FROM recipe_ingredients i WHERE i.recipe_id = r.id),
      (SELECT count(*) FROM recipe_steps s WHERE s.recipe_id = r.id)
    FROM recipes r`);
  return {
    recipes: new Map(
      found.map(([id, title, ingredients, steps]) => [id, { title, ingredients, steps }]),
    ),
    rows: new Map(
      OWN_TABLES.filter((name) => tables.has(name)).map((name) => {
        const [count] = db.values<[number]>(sql`SELECT count(*) FROM ${sql.identifier(name)}`);
        return [name, count?.[0] ?? 0];
      }),
    ),
  };
}

/** Throws when something the user had is gone or can no longer be read. */
function checkContents(db: AppDb, before: Contents): void {
  const after = contentsOf(db);
  for (const [id, had] of before.recipes) {
    const has = after.recipes.get(id);
    if (!has) throw new UpgradeError(`Recipe missing after the update: ${id}`);
    if (has.title !== had.title) throw new UpgradeError(`Title changed by the update: ${id}`);
    if (has.ingredients < had.ingredients || has.steps < had.steps) {
      throw new UpgradeError(`Recipe incomplete after the update: ${id}`);
    }
  }
  for (const [name, count] of before.rows) {
    if ((after.rows.get(name) ?? 0) < count) {
      throw new UpgradeError(`Rows missing after the update: ${name}`);
    }
  }
  // Reads every column the way the app does: broken lists and wrong columns show up here.
  for (const table of [recipes, recipeIngredients, recipeSteps]) db.select().from(table).all();
}

/** Whether this start converts data of the user: a newer database version or newer seed data. */
export function needsUpgrade(db: AppDb): boolean {
  const tables = tablesOf(db);
  // A new installation has nothing to convert yet.
  if (!tables.has('recipes')) return false;
  if (!tables.has('__drizzle_migrations') || !tables.has('app_meta')) return true;
  const [last] = db.values<[number | null]>(sql`SELECT max(created_at) FROM __drizzle_migrations`);
  return Number(last?.[0] ?? 0) < LAST_MIGRATION || readSeedVersion(db) < SEED_VERSION;
}

export async function upgradeDatabase(
  db: AppDb,
  work: {
    /** Applies the missing migrations in one transaction. */
    migrate: () => Promise<void> | void;
    /** Brings seed data and calculated facts up to date. */
    seed: () => void;
    copy: SafetyCopy;
  },
): Promise<void> {
  if (!needsUpgrade(db)) {
    await work.migrate();
    work.seed();
    return;
  }

  const before = contentsOf(db);
  let saved = false;
  try {
    work.copy.save();
    saved = true;
  } catch {
    // No room for a copy. The update itself still changes everything or nothing.
  }
  try {
    await work.migrate();
    work.seed();
    checkContents(db, before);
  } catch (error) {
    if (saved) work.copy.restore();
    if (error instanceof UpgradeError) throw error;
    throw new UpgradeError(error instanceof Error ? error.message : String(error));
  }
}
