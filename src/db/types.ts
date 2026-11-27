import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema/tables';

export type Schema = typeof schema;

/**
 * Any synchronous SQLite Drizzle database with our schema: expo-sqlite in the
 * app, sql.js in tests. Repositories only depend on this type.
 */
export type AppDb = BaseSQLiteDatabase<'sync', unknown, Schema>;
