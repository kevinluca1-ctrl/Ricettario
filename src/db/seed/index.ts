import { eq, sql } from 'drizzle-orm';

import { ensureHomes } from '../repositories/homes';
import { migrateRecipeTermsToIds } from '../repositories/terms';
import {
  appMeta,
  dietDefinitions,
  dishes,
  ingredientNutrition,
  ingredients,
  places,
  stores,
  terms,
  themes,
} from '../schema/tables';
import type { AppDb } from '../types';
import { repairCutWords } from './cutWords';
import { DIET_SEED } from './diets';
import { DISH_SEED } from './dishes';
import { INGREDIENT_SEED } from './ingredients';
import { NUTRITION_SEED } from './nutrition';
import { PLACE_SEED } from './places';
import { STORE_SEED } from './stores';
import { TERM_SEED } from './terms';
import { THEME_SEED } from './themes';

/**
 * Bump when seed data changes. Seeded rows are upserted, so updates reach
 * existing installs; rows the user created are never touched.
 */
export const SEED_VERSION = 17;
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
  ensureHomes(db);
  if (readSeedVersion(db) >= SEED_VERSION) return false;

  db.transaction((tx) => {
    for (const chunk of chunks(INGREDIENT_SEED, CHUNK)) {
      tx.insert(ingredients)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: ingredients.id,
          set: {
            names: sql`excluded.names`,
            synonyms: sql`excluded.synonyms`,
            category: sql`excluded.category`,
            defaultUnit: sql`excluded.default_unit`,
            dietFlags: sql`excluded.diet_flags`,
            allergens: sql`excluded.allergens`,
            densityGPerMl: sql`excluded.density_g_per_ml`,
            avgUnitWeightG: sql`excluded.avg_unit_weight_g`,
            isLiquid: sql`excluded.is_liquid`,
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
    // Stores: new ones arrive; name, kind, hidden, favorite and order are the user's to change.
    tx.insert(stores)
      .values(STORE_SEED.map((row) => ({ ...row, isSeeded: true })))
      .onConflictDoUpdate({
        target: stores.id,
        set: {
          country: sql`excluded.country`,
          isSeeded: true,
        },
      })
      .run();
    // Nutrition per 100 g (BLS 4.0 / CIQUAL 2020). Values the user changed stay.
    for (const chunk of chunks(NUTRITION_SEED, CHUNK)) {
      tx.insert(ingredientNutrition)
        .values(chunk)
        .onConflictDoUpdate({
          target: ingredientNutrition.ingredientId,
          set: {
            kcal: sql`excluded.kcal`,
            proteinG: sql`excluded.protein_g`,
            fatG: sql`excluded.fat_g`,
            satFatG: sql`excluded.sat_fat_g`,
            carbsG: sql`excluded.carbs_g`,
            sugarG: sql`excluded.sugar_g`,
            fiberG: sql`excluded.fiber_g`,
            saltG: sql`excluded.salt_g`,
            source: sql`excluded.source`,
            sourceVersion: sql`excluded.source_version`,
          },
          setWhere: sql`${ingredientNutrition.isUserOverride} = 0`,
        })
        .run();
    }
    // Diet rules: inserted once, so thresholds the user edits later are kept.
    tx.insert(dietDefinitions)
      .values([...DIET_SEED])
      .onConflictDoNothing()
      .run();
    // Parents come first in PLACE_SEED, so chunked inserts keep foreign keys valid.
    for (const chunk of chunks(PLACE_SEED, CHUNK)) {
      tx.insert(places)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: places.id,
          set: {
            parentId: sql`excluded.parent_id`,
            level: sql`excluded.level`,
            names: sql`excluded.names`,
            isoCode: sql`excluded.iso_code`,
            isSeeded: true,
          },
        })
        .run();
    }
    for (const chunk of chunks(THEME_SEED, CHUNK)) {
      tx.insert(themes)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: themes.id,
          set: {
            type: sql`excluded.type`,
            names: sql`excluded.names`,
            period: sql`excluded.period`,
            months: sql`excluded.months`,
            placeId: sql`excluded.place_id`,
            isSeeded: true,
          },
        })
        .run();
    }
    // Dish dictionary for smart entry; after places, which its rows point to.
    for (const chunk of chunks(DISH_SEED, CHUNK)) {
      tx.insert(dishes)
        .values(chunk.map((row) => ({ ...row, isSeeded: true })))
        .onConflictDoUpdate({
          target: dishes.id,
          set: {
            names: sql`excluded.names`,
            aliases: sql`excluded.aliases`,
            cuisine: sql`excluded.cuisine`,
            course: sql`excluded.course`,
            placeId: sql`excluded.place_id`,
            themeIds: sql`excluded.theme_ids`,
            difficulty: sql`excluded.difficulty`,
            prepMin: sql`excluded.prep_min`,
            cookMin: sql`excluded.cook_min`,
            keyIngredientIds: sql`excluded.key_ingredient_ids`,
            wikidataId: sql`excluded.wikidata_id`,
            isSeeded: true,
          },
        })
        .run();
    }
    // Version 2 introduced the term library: convert older free-text values.
    migrateRecipeTermsToIds(tx);
    // Version 17: words the import had cut get their letters back.
    repairCutWords(tx);
    tx.insert(appMeta)
      .values({ key: SEED_VERSION_KEY, value: String(SEED_VERSION) })
      .onConflictDoUpdate({ target: appMeta.key, set: { value: String(SEED_VERSION) } })
      .run();
  });
  return true;
}
