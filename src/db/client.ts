import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema/tables';

export const DATABASE_NAME = 'ricettario.db';

export function openAppDatabase() {
  const sqlite = openDatabaseSync(DATABASE_NAME);
  sqlite.execSync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  return drizzle(sqlite, { schema });
}

export type ExpoAppDb = ReturnType<typeof openAppDatabase>;
