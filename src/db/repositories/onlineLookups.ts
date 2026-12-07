import { eq } from 'drizzle-orm';

import { onlineLookups } from '../schema/tables';
import type { AppDb } from '../types';

/** Saved answers older than this are fetched again. */
export const LOOKUP_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

/** The saved answer for this key, or null when there is none or it is too old. */
export function readLookup(db: AppDb, key: string, now: number = Date.now()): string | null {
  const row = db.select().from(onlineLookups).where(eq(onlineLookups.key, key)).get();
  if (!row || now - row.fetchedAt > LOOKUP_MAX_AGE_MS) return null;
  return row.payload;
}

export function writeLookup(db: AppDb, key: string, payload: string, now: number = Date.now()) {
  db.insert(onlineLookups)
    .values({ key, payload, fetchedAt: now })
    .onConflictDoUpdate({ target: onlineLookups.key, set: { payload, fetchedAt: now } })
    .run();
}
