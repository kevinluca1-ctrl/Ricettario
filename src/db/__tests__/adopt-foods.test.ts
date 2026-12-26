/** @jest-environment node */
import { eq, sql } from 'drizzle-orm';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import { restoreSnapshot, snapshot } from '../backup/backup';
import { foodPlacer } from '../repositories/ownFoods';
import { createRecipe, getRecipe } from '../repositories/recipes';
import * as schema from '../schema/tables';
import { runSeed } from '../seed';
import { adoptKnownFoods } from '../seed/adoptFoods';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const { appMeta, ingredients, inventoryItems, myCollections, recipeNutrition, shoppingItems } =
  schema;

let db: AppDb;
const OWN = 'own.flour';
const ownFood = (names: Record<string, string>, id = OWN) =>
  db.insert(ingredients).values({ id, names, category: 'other', isSeeded: false }).run();
const own = () =>
  db
    .select()
    .from(ingredients)
    .where(eq(ingredients.isSeeded, false))
    .all()
    .map((row) => row.id);

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});

// Until 1.0.1 "Mehl" became an ingredient of its own, without nutrition or allergens.
describe('an own ingredient the list knows by now', () => {
  it('is replaced by it everywhere, and what was written stays', () => {
    ownFood({ de: 'Mehl' });
    const id = createRecipe(
      db,
      {
        title: 'Pfannkuchen',
        servingsBase: 2,
        ingredients: [
          { rawText: 'Mehl', ingredientId: OWN, quantity: 200, unit: 'g' },
          {
            rawText: 'Milch',
            ingredientId: 'milk',
            alternatives: [{ ingredientId: OWN, rawText: 'Mehl' }],
          },
        ],
      },
      { languageOriginal: 'de' },
    );
    const now = Date.now();
    db.insert(myCollections)
      .values({
        id: 'c1',
        name: 'Backen',
        kind: 'rule',
        ingredientIds: [OWN, 'milk', 'flour_405'],
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.run(sql`UPDATE app_meta SET value = '16' WHERE key = 'seed_version'`);

    expect(runSeed(db)).toBe(true);

    const [flour, milk] = getRecipe(db, id)?.ingredients ?? [];
    expect(flour).toMatchObject({ rawText: 'Mehl', ingredientId: 'flour_405', quantity: 200 });
    expect(milk?.alternatives).toEqual([{ ingredientId: 'flour_405', rawText: 'Mehl' }]);
    expect(db.select().from(myCollections).get()?.ingredientIds).toEqual(['flour_405', 'milk']);
    expect(own()).toEqual([]);
    // The recipe has the nutrition of flour from now on.
    expect(db.select().from(recipeNutrition).get()?.perRecipe.kcal).toBeGreaterThan(500);
  });

  it('is found under the new one when it is typed again', () => {
    ownFood({ de: 'Mehl' });
    adoptKnownFoods(db);
    expect(foodPlacer(db, 'de')('Mehl')).toBe('flour_405');
  });

  // A table added later must not be forgotten: its rows would lose their ingredient.
  it('leaves nothing pointing to the old one, in any table', () => {
    ownFood({ en: 'Flour' });
    const linked = Object.values(schema)
      .filter((value) => typeof value === 'object' && value !== null)
      .flatMap((table) => {
        const config = getTableConfig(table as SQLiteTable);
        return config.foreignKeys.flatMap((key) => {
          const { foreignTable, columns } = key.reference();
          return foreignTable === ingredients ? [`${config.name}.${columns[0]?.name}`] : [];
        });
      });
    db.run(sql`PRAGMA foreign_keys = OFF`);
    db.insert(inventoryItems)
      .values({ id: 'i1', name: 'Flour', ingredientId: OWN, createdAt: 1, updatedAt: 1 } as never)
      .run();
    db.insert(shoppingItems)
      .values({ id: 's1', name: 'Flour', ingredientId: OWN, createdAt: 1, updatedAt: 1 } as never)
      .run();
    db.run(
      sql`INSERT INTO ingredient_spellings (key, ingredient_id, learned_at) VALUES ('meel', ${OWN}, 1)`,
    );
    db.run(
      sql`INSERT INTO food_aisles (id, store_id, ingredient_id, aisle) VALUES (${`any:${OWN}`}, NULL, ${OWN}, 'baking')`,
    );
    adoptKnownFoods(db);
    expect(linked.length).toBeGreaterThan(6);
    for (const place of linked) {
      const [table = '', column = ''] = place.split('.');
      const [row] = db.values<[number]>(
        sql`SELECT count(*) FROM ${sql.identifier(table)} WHERE ${sql.identifier(column)} = ${OWN}`,
      );
      expect([place, row?.[0]]).toEqual([place, 0]);
    }
    expect(db.select().from(inventoryItems).get()?.ingredientId).toBe('flour_405');
    expect(db.select().from(shoppingItems).get()?.ingredientId).toBe('flour_405');
    expect(
      db.values(sql`SELECT id, ingredient_id FROM food_aisles WHERE ingredient_id = 'flour_405'`),
    ).toEqual([['any:flour_405', 'flour_405']]);
  });

  it('stays when its names do not agree, or the list does not know it', () => {
    ownFood({ de: 'Mehl', en: 'Milk' }, 'own.a');
    ownFood({ de: 'Omas Mehlmischung' }, 'own.b');
    adoptKnownFoods(db);
    expect(own().sort()).toEqual(['own.a', 'own.b']);
  });

  it('stays when somebody gave it nutrition values', () => {
    ownFood({ de: 'Mehl' });
    db.insert(schema.ingredientNutrition)
      .values({ ingredientId: OWN, kcal: 300, isUserOverride: true })
      .run();
    adoptKnownFoods(db);
    expect(own()).toEqual([OWN]);
  });

  it('is replaced in a backup of an older version as well', () => {
    ownFood({ de: 'Mehl' });
    const id = createRecipe(db, {
      title: 'Pfannkuchen',
      ingredients: [{ rawText: 'Mehl', ingredientId: OWN, quantity: 200, unit: 'g' }],
    });
    const old = snapshot(db);
    db.delete(schema.recipes).run();
    adoptKnownFoods(db);
    expect(own()).toEqual([]);

    restoreSnapshot(db, old);
    expect(getRecipe(db, id)?.ingredients[0]).toMatchObject({
      rawText: 'Mehl',
      ingredientId: 'flour_405',
    });
    expect(own()).toEqual([]);
  });

  it('is only looked for when there is something new', () => {
    expect(db.select().from(appMeta).all().length).toBeGreaterThan(0);
    expect(runSeed(db)).toBe(false);
  });
});
