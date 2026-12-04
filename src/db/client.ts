import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import { createChangeTracker, registerTracker } from './changes';
import * as schema from './schema/tables';

export const DATABASE_NAME = 'ricettario.db';

export function openAppDatabase() {
  const sqlite = openDatabaseSync(DATABASE_NAME);
  sqlite.execSync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const tracker = createChangeTracker();
  const db = drizzle(sqlite, { schema, logger: tracker.logger });
  registerTracker(db, tracker);
  return db;
}

export type ExpoAppDb = ReturnType<typeof openAppDatabase>;
