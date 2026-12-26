// Upgrades databases created at every past migration to the current schema and seed,
// the way a phone with an older app version does, and checks that no user data is lost.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sql-js';
import { migrate } from 'drizzle-orm/sql-js/migrator';
import initSqlJs, { type Database } from 'sql.js';

import { createChangeTracker, registerTracker } from '../changes';
import { getRecipe } from '../repositories/recipes';
import { ensureRecipeFacts } from '../repositories/derived';
import * as schema from '../schema/tables';
import { runSeed, SEED_VERSION } from '../seed';

const MIGRATIONS = path.join(__dirname, '../migrations');

type Journal = { entries: { idx: number; tag: string }[] };
const journal = JSON.parse(
  fs.readFileSync(path.join(MIGRATIONS, 'meta/_journal.json'), 'utf8'),
) as Journal;

/** A migrations folder holding only the first `count` migrations, like an older app. */
function migrationsUpTo(count: number): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ricettario-migrations-'));
  fs.mkdirSync(path.join(dir, 'meta'));
  const entries = journal.entries.slice(0, count);
  fs.writeFileSync(path.join(dir, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));
  for (const entry of entries) {
    fs.copyFileSync(path.join(MIGRATIONS, `${entry.tag}.sql`), path.join(dir, `${entry.tag}.sql`));
  }
  return dir;
}

function open(sqlite: Database) {
  const tracker = createChangeTracker();
  const db = drizzle(sqlite, { schema, logger: tracker.logger });
  registerTracker(db, tracker);
  return db;
}

const NOW = 1_780_000_000_000;

/** User data written with the columns of the first schema, so it fits every version. */
function insertFixture(sqlite: Database, applied: number) {
  sqlite.run(
    `INSERT INTO ingredients (id, names, category, is_seeded)
     VALUES ('tomato', '{"de":"Alt","en":"Old","it":"Vecchio"}', 'vegetable', 1),
            ('user_spice', '{"de":"Meine Würze","en":"My spice","it":"La mia spezia"}', 'spice', 0)`,
  );
  sqlite.run(
    `INSERT INTO recipes (id, title, servings_base, tags, is_favorite, notes, created_at, updated_at)
     VALUES ('r1', 'Sugo della nonna', 2, '[]', 1, 'Family recipe', ${NOW}, ${NOW})`,
  );
  sqlite.run(
    `INSERT INTO recipe_ingredients (id, recipe_id, ingredient_id, raw_text, quantity, unit, order_index)
     VALUES ('ri1', 'r1', 'tomato', 'tomatoes', 400, 'g', 0),
            ('ri2', 'r1', 'user_spice', 'my spice', 1, 'tsp', 1),
            ('ri3', 'r1', NULL, 'love', NULL, NULL, 2)`,
  );
  sqlite.run(
    `INSERT INTO recipe_steps (id, recipe_id, order_index, text, duration_sec, timer)
     VALUES ('s1', 'r1', 0, 'Simmer slowly.', 3600, 1)`,
  );
  sqlite.run(
    `INSERT INTO photos (id, owner_type, owner_id, uri_local, width, height, created_at)
     VALUES ('p1', 'recipe', 'r1', 'photos/p1.jpg', 1200, 900, ${NOW})`,
  );
  sqlite.run(`UPDATE recipes SET cover_photo_id = 'p1' WHERE id = 'r1'`);
  if (applied >= 2) {
    // Terms exist from migration 0001 on.
    sqlite.run(
      `INSERT INTO terms (id, kind, names, is_seeded)
       VALUES ('user_tag', 'tag', '{"de":"Sonntag","en":"Sunday","it":"Domenica"}', 0)`,
    );
    sqlite.run(`UPDATE recipes SET tags = '["user_tag"]' WHERE id = 'r1'`);
  }
}

/** Column names and types per table, to compare an upgraded schema with a fresh one. */
function schemaOf(sqlite: Database): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const tables = sqlite.exec(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  )[0];
  for (const [name] of tables?.values ?? []) {
    const columns = sqlite.exec(`PRAGMA table_info(\`${String(name)}\`)`)[0];
    result[String(name)] = (columns?.values ?? [])
      .map((column) => `${String(column[1])} ${String(column[2])} ${String(column[4])}`)
      .sort();
  }
  return result;
}

describe('migration upgrade', () => {
  let SQL: Awaited<ReturnType<typeof initSqlJs>>;
  let freshSchema: Record<string, string[]>;

  beforeAll(async () => {
    SQL = await initSqlJs();
    const fresh = new SQL.Database();
    migrate(open(fresh), { migrationsFolder: MIGRATIONS });
    freshSchema = schemaOf(fresh);
  });

  it('knows every migration file', () => {
    const files = fs.readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql'));
    expect(files.sort()).toEqual(journal.entries.map((entry) => `${entry.tag}.sql`).sort());
  });

  const startPoints = journal.entries.map((entry) => [entry.tag, entry.idx + 1] as const);

  it.each(startPoints)('upgrades a database last migrated to %s', (_tag, applied) => {
    const sqlite = new SQL.Database();
    sqlite.run('PRAGMA foreign_keys = ON;');
    const db = open(sqlite);
    const oldFolder = migrationsUpTo(applied);
    try {
      migrate(db, { migrationsFolder: oldFolder });
    } finally {
      fs.rmSync(oldFolder, { recursive: true, force: true });
    }
    insertFixture(sqlite, applied);

    // What the app does on start: migrate, seed, rebuild derived facts.
    migrate(db, { migrationsFolder: MIGRATIONS });
    runSeed(db);
    ensureRecipeFacts(db);

    expect(schemaOf(sqlite)).toEqual(freshSchema);

    const detail = getRecipe(db, 'r1');
    expect(detail).not.toBeNull();
    expect(detail?.recipe).toMatchObject({
      title: 'Sugo della nonna',
      servingsBase: 2,
      isFavorite: true,
      notes: 'Family recipe',
      coverPhotoId: 'p1',
      appliances: [],
    });
    expect(detail?.ingredients.map((line) => [line.rawText, line.ingredientId])).toEqual([
      ['tomatoes', 'tomato'],
      ['my spice', 'user_spice'],
      ['love', null],
    ]);
    expect(detail?.ingredients.every((line) => line.alternatives.length === 0)).toBe(true);
    expect(detail?.steps).toHaveLength(1);
    expect(detail?.steps[0]).toMatchObject({ text: 'Simmer slowly.', durationSec: 3600 });
    expect(detail?.photos.map((photo) => [photo.id, photo.uriLocal, photo.thumbUri])).toEqual([
      ['p1', 'photos/p1.jpg', null],
    ]);
    if (applied >= 2) expect(detail?.recipe.tags).toEqual(['user_tag']);

    // The seed refreshes its own rows and leaves the user's alone.
    const tomato = db
      .select()
      .from(schema.ingredients)
      .where(eq(schema.ingredients.id, 'tomato'))
      .get();
    expect(tomato?.names.en).toBe('Tomato');
    const spice = db
      .select()
      .from(schema.ingredients)
      .where(eq(schema.ingredients.id, 'user_spice'))
      .get();
    expect(spice).toMatchObject({ isSeeded: false, names: { en: 'My spice' } });
    if (applied >= 2) {
      const tag = db.select().from(schema.terms).where(eq(schema.terms.id, 'user_tag')).get();
      expect(tag).toMatchObject({ isSeeded: false, names: { en: 'Sunday' } });
    }

    const seedVersion = db
      .select()
      .from(schema.appMeta)
      .where(eq(schema.appMeta.key, 'seed_version'))
      .get();
    expect(Number(seedVersion?.value)).toBe(SEED_VERSION);
    const facts = db
      .select()
      .from(schema.recipeNutrition)
      .where(eq(schema.recipeNutrition.recipeId, 'r1'))
      .get();
    expect(facts?.completeness).toBeGreaterThan(0);
  });
});

/**
 * The rule of docs/ENGINEERING.md, "Updates never cost a recipe": what is already on phones
 * is never edited, and a migration adds or converts, it does not throw away.
 */
describe('migration files', () => {
  const sqlOf = (tag: string) => fs.readFileSync(path.join(MIGRATIONS, `${tag}.sql`), 'utf8');

  it('are never changed once they exist', () => {
    const sums = Object.fromEntries(
      journal.entries.map(({ tag }) => [
        tag,
        createHash('sha256').update(sqlOf(tag)).digest('hex').slice(0, 16),
      ]),
    );
    // A new migration adds one line here (npx jest migration-upgrade -u). Any other change is a bug.
    expect(sums).toMatchSnapshot();
  });

  it.each(journal.entries.map(({ tag }) => tag))('%s deletes no data', (tag) => {
    const statements = sqlOf(tag).split('--> statement-breakpoint');
    const destructive = statements.filter((statement) =>
      /\bDROP\s+(TABLE|COLUMN)\b|\bDELETE\s+FROM\b|\bTRUNCATE\b/i.test(statement),
    );
    expect(destructive).toEqual([]);
  });
});
