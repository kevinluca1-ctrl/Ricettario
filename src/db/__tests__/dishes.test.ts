/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { restoreSnapshot, snapshot } from '../backup/backup';
import { listHabitRows } from '../repositories/dishes';
import { createRecipe } from '../repositories/recipes';
import { appMeta, dishes } from '../schema/tables';
import { runSeed } from '../seed';
import { DISH_SEED } from '../seed/dishes';
import { DISH_THEMES } from '../seed/dishesWorld';
import { INGREDIENT_SEED } from '../seed/ingredients';
import { PLACE_SEED } from '../seed/places';
import { TERM_SEED } from '../seed/terms';
import { createTestDb } from '../testing/testDb';

describe('dish dictionary seed', () => {
  const termIds = new Set(TERM_SEED.map((term) => term.id));
  const placeIds = new Set(PLACE_SEED.map((place) => place.id));
  const ingredientIds = new Set(INGREDIENT_SEED.map((ingredient) => ingredient.id));

  it('has unique ascii slug ids', () => {
    const ids = DISH_SEED.map((dish) => dish.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !/^[a-z][a-z0-9_]*$/.test(id))).toEqual([]);
  });

  it('points only to terms, places and ingredients that exist', () => {
    const broken = DISH_SEED.flatMap((dish) => [
      ...(dish.cuisine && !termIds.has(dish.cuisine) ? [`${dish.id}: ${dish.cuisine}`] : []),
      ...(dish.course && !termIds.has(dish.course) ? [`${dish.id}: ${dish.course}`] : []),
      ...(dish.placeId && !placeIds.has(dish.placeId) ? [`${dish.id}: ${dish.placeId}`] : []),
      ...dish.keyIngredientIds
        .filter((id) => !ingredientIds.has(id))
        .map((id) => `${dish.id}: ${id}`),
    ]);
    expect(broken).toEqual([]);
  });

  it('names every dish in all three languages with a capital first letter', () => {
    const bad = DISH_SEED.flatMap((dish) =>
      (['de', 'en', 'it'] as const)
        .filter((lang) => !/^[\p{Lu}\d]/u.test(dish.names[lang]))
        .map((lang) => `${dish.id}.${lang}: ${dish.names[lang]}`),
    );
    expect(bad).toEqual([]);
  });

  it('covers Sardinia in depth', () => {
    const sardinian = DISH_SEED.filter((dish) => dish.placeId?.startsWith('it.sardegna'));
    expect(sardinian.length).toBeGreaterThanOrEqual(25);
  });

  it('keeps typical times plausible', () => {
    const odd = DISH_SEED.filter(
      (dish) =>
        (dish.prepMin ?? 0) < 0 ||
        (dish.cookMin ?? 0) < 0 ||
        (dish.prepMin ?? 0) + (dish.cookMin ?? 0) > 8 * 60,
    ).map((dish) => dish.id);
    expect(odd).toEqual([]);
  });
});

describe('wider library', () => {
  it('has no name twice in a language, and feasts name known dishes', () => {
    for (const language of ['de', 'en', 'it'] as const) {
      const names = DISH_SEED.map((dish) => dish.names[language]?.toLowerCase());
      expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
    }
    const ids = new Set(DISH_SEED.map((dish) => dish.id));
    expect(ids.size).toBe(DISH_SEED.length);
    expect(
      Object.values(DISH_THEMES)
        .flat()
        .filter((id) => !ids.has(id)),
    ).toEqual([]);
  });
});

describe('dishes table', () => {
  it('is seeded, updated on reseed and leaves own dishes alone', async () => {
    const db = await createTestDb();
    runSeed(db);
    expect(db.select().from(dishes).all()).toHaveLength(DISH_SEED.length);

    db.insert(dishes)
      .values({
        id: 'own_sugo',
        names: { de: 'Nonnas Sugo', en: 'Nonna’s sugo', it: 'Sugo della nonna' },
      })
      .run();
    db.update(dishes)
      .set({ names: { de: 'Alt', en: 'Old', it: 'Vecchio' }, difficulty: 'hard' })
      .where(eq(dishes.id, 'carbonara'))
      .run();
    db.delete(dishes).where(eq(dishes.id, 'favata')).run();

    // An app update runs the seed again.
    db.update(appMeta).set({ value: '0' }).where(eq(appMeta.key, 'seed_version')).run();
    runSeed(db);

    const carbonara = db.select().from(dishes).where(eq(dishes.id, 'carbonara')).get();
    expect(carbonara?.names.it).toBe('Spaghetti alla carbonara');
    expect(carbonara?.difficulty).toBe('medium');
    expect(db.select().from(dishes).where(eq(dishes.id, 'favata')).get()).toBeDefined();
    const own = db.select().from(dishes).where(eq(dishes.id, 'own_sugo')).get();
    expect(own).toMatchObject({ isSeeded: false, names: { it: 'Sugo della nonna' } });
  });

  it('backs up own dishes only and restores them', async () => {
    const db = await createTestDb();
    runSeed(db);
    db.insert(dishes)
      .values({
        id: 'own_sugo',
        names: { de: 'Nonnas Sugo', en: 'Nonna’s sugo', it: 'Sugo della nonna' },
        placeId: 'it.sardegna.gallura',
      })
      .run();
    const data = snapshot(db);
    expect(data.tables.dishes?.map((row) => row.id)).toEqual(['own_sugo']);

    const target = await createTestDb();
    runSeed(target);
    restoreSnapshot(target, data);
    expect(target.select().from(dishes).all()).toHaveLength(DISH_SEED.length + 1);
    expect(target.select().from(dishes).where(eq(dishes.id, 'own_sugo')).get()?.placeId).toBe(
      'it.sardegna.gallura',
    );
  });
});

describe('habit rows', () => {
  it('reads cuisine, course, tags and servings of own recipes, not variants', async () => {
    const db = await createTestDb();
    runSeed(db);
    createRecipe(db, {
      title: 'Sugo',
      cuisine: 'cuisine.italian',
      course: 'course.main',
      tags: ['tag.under_30_min'],
      servingsBase: 2,
    });
    createRecipe(db, { title: 'Plain' });
    expect(listHabitRows(db)).toEqual(
      expect.arrayContaining([
        {
          cuisine: 'cuisine.italian',
          course: 'course.main',
          tags: ['tag.under_30_min'],
          servings: 2,
        },
        { cuisine: null, course: null, tags: [], servings: 4 },
      ]),
    );
    expect(listHabitRows(db)).toHaveLength(2);
  });
});
