import path from 'node:path';

import { drizzle } from 'drizzle-orm/sql-js';
import { migrate } from 'drizzle-orm/sql-js/migrator';
import initSqlJs from 'sql.js';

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
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '../migrations') });
  return db;
}
