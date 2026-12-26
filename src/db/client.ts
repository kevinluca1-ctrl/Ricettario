import { drizzle } from 'drizzle-orm/expo-sqlite';
import { backupDatabaseSync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { createChangeTracker, registerTracker } from './changes';
import * as schema from './schema/tables';
import type { SafetyCopy } from './upgrade';

export const DATABASE_NAME = 'ricettario.db';
/** The state before the last update; the next update replaces it. */
const COPY_NAME = 'ricettario-before-update.db';

export function openAppDatabase() {
  const sqlite = openDatabaseSync(DATABASE_NAME);
  sqlite.execSync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const tracker = createChangeTracker();
  const db = drizzle(sqlite, { schema, logger: tracker.logger });
  registerTracker(db, tracker);
  return db;
}

function copyDatabase(from: SQLiteDatabase, to: SQLiteDatabase): void {
  backupDatabaseSync({ sourceDatabase: from, destDatabase: to });
}

/** SQLite's own backup: a complete copy, also of what still waits in the write-ahead log. */
export function safetyCopy(db: ExpoAppDb): SafetyCopy {
  const withCopy = (work: (copy: SQLiteDatabase) => void) => {
    const copy = openDatabaseSync(COPY_NAME);
    try {
      work(copy);
    } finally {
      copy.closeSync();
    }
  };
  return {
    save: () => withCopy((copy) => copyDatabase(db.$client, copy)),
    restore: () => withCopy((copy) => copyDatabase(copy, db.$client)),
  };
}

export type ExpoAppDb = ReturnType<typeof openAppDatabase>;
