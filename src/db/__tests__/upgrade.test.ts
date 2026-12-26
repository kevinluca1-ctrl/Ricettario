/** @jest-environment node */
// A new app version converts the database on the phone by itself. These tests hold the promise
// behind it: a copy is made first, and if a recipe is missing afterwards, the copy comes back.
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sql-js';
import initSqlJs from 'sql.js';

import { createRecipe } from '../repositories/recipes';
import * as schema from '../schema/tables';
import { runSeed, SEED_VERSION } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';
import { LAST_MIGRATION, upgradeDatabase, UpgradeError } from '../upgrade';

let db: AppDb;
let calls: string[];
const copy = {
  save: () => void calls.push('save'),
  restore: () => void calls.push('restore'),
};
const step =
  (name: string, work: () => void = () => {}) =>
  () => {
    calls.push(name);
    work();
  };

/** Like a phone whose app was last updated before the newest migration. */
const pretendOlder = () => {
  db.run(sql`DELETE FROM __drizzle_migrations WHERE created_at = ${LAST_MIGRATION}`);
};

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  createRecipe(db, {
    title: 'Sugo della nonna',
    ingredients: [{ rawText: 'Pomodori' }, { rawText: 'Basilico' }],
    steps: [{ text: 'Cuocere piano.' }],
  });
  calls = [];
});

const run = (work: { migrate?: () => void; seed?: () => void } = {}) =>
  upgradeDatabase(db, {
    migrate: step('migrate', work.migrate),
    seed: step('seed', work.seed),
    copy,
  });

describe('updating the database to a new app version', () => {
  it('copies the data first when there is something to convert', async () => {
    pretendOlder();
    await run();
    expect(calls).toEqual(['save', 'migrate', 'seed']);
  });

  it('copies it for new seed data too, and not at all on an ordinary start', async () => {
    await run();
    expect(calls).toEqual(['migrate', 'seed']);
    calls = [];
    db.update(schema.appMeta)
      .set({ value: String(SEED_VERSION - 1) })
      .run();
    await run();
    expect(calls).toEqual(['save', 'migrate', 'seed']);
  });

  it('needs no copy of an app that was just installed', async () => {
    const SQL = await initSqlJs();
    const empty = drizzle(new SQL.Database(), { schema });
    await upgradeDatabase(empty, { migrate: step('migrate'), seed: step('seed'), copy });
    expect(calls).toEqual(['migrate', 'seed']);
  });

  it.each([
    ['a recipe', () => db.run(sql`DELETE FROM recipes`)],
    ['a step', () => db.delete(schema.recipeSteps).run()],
    ['an ingredient line', () => db.run(sql`DELETE FROM recipe_ingredients WHERE order_index = 1`)],
    ['a title', () => db.run(sql`UPDATE recipes SET title = ''`)],
    ['readable data', () => db.run(sql`UPDATE recipes SET tags = '[broken'`)],
  ])('brings the copy back when %s is lost', async (_what, damage) => {
    pretendOlder();
    await expect(run({ migrate: damage })).rejects.toThrow(UpgradeError);
    expect(calls).toEqual(['save', 'migrate', 'seed', 'restore']);
  });

  it('brings the copy back when the update itself fails, and says why', async () => {
    pretendOlder();
    const fail = () => {
      throw new Error('disk I/O error');
    };
    await expect(run({ seed: fail })).rejects.toThrow(/disk I\/O error/);
    expect(calls).toEqual(['save', 'migrate', 'seed', 'restore']);
  });

  it('still updates when no copy could be made: every step is all or nothing', async () => {
    pretendOlder();
    const full = {
      save: () => {
        throw new Error('no space left');
      },
      restore: copy.restore,
    };
    await upgradeDatabase(db, { migrate: step('migrate'), seed: step('seed'), copy: full });
    expect(calls).toEqual(['migrate', 'seed']);
  });
});
