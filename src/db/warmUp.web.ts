import { openDatabaseAsync } from 'expo-sqlite';

import { DATABASE_NAME } from './client';

/** The browser loads SQLite in a worker; synchronous calls work only once that is done. */
export async function warmUpDatabase(): Promise<void> {
  const database = await openDatabaseAsync(DATABASE_NAME);
  await database.closeAsync();
}
