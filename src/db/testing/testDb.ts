import path from 'node:path';

import { drizzle } from 'drizzle-orm/sql-js';
import { migrate } from 'drizzle-orm/sql-js/migrator';
import initSqlJs from 'sql.js';

import { createChangeTracker, registerTracker } from '../changes';
import * as schema from '../schema/tables';
import type { AppDb } from '../types';

/**
 * Fresh in-memory database with the same migrations the app runs.
 * Only for tests (needs Node).
 */
export async function createTestDb(): Promise<AppDb> {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  sqlite.run('PRAGMA foreign_keys = ON;');
  const tracker = createChangeTracker();
  const db = drizzle(sqlite, { schema, logger: tracker.logger });
  migrate(db, { migrationsFolder: path.join(__dirname, '../migrations') });
  registerTracker(db, tracker);
  return db;
}
