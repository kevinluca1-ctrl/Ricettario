// Several recipes collected at once (docs/adr/0041): each is a draft of its own with a place
// among the others, so it stays until it is saved or thrown away.
import { and, asc, eq, isNotNull, max } from 'drizzle-orm';

import { recipeDrafts } from '../schema/tables';
import type { AppDb } from '../types';
import type { DraftRow } from './drafts';

/** All of them, in the order they were collected. */
export function listBatch(db: AppDb): DraftRow[] {
  return db
    .select()
    .from(recipeDrafts)
    .where(isNotNull(recipeDrafts.batchPosition))
    .orderBy(asc(recipeDrafts.batchPosition))
    .all();
}

/** Writes one that is being collected; a new one comes last. */
export function keepCollected(
  db: AppDb,
  { id, payload }: { id: string; payload: string },
  now: number = Date.now(),
): void {
  const last = db
    .select({ at: max(recipeDrafts.batchPosition) })
    .from(recipeDrafts)
    .get();
  db.insert(recipeDrafts)
    .values({
      id,
      kind: 'import',
      recipeId: null,
      title: '',
      payload,
      batchPosition: (last?.at ?? 0) + 1,
      batchState: 'collecting',
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({ target: recipeDrafts.id, set: { payload, updatedAt: now } })
    .run();
}

/** Everything collected so far waits to be read. */
export function startReading(db: AppDb): void {
  db.update(recipeDrafts)
    .set({ batchState: 'waiting' })
    .where(eq(recipeDrafts.batchState, 'collecting'))
    .run();
}

export function waitingRecipes(db: AppDb): DraftRow[] {
  return listBatch(db).filter((row) => row.batchState === 'waiting');
}

/** Only while it still waits: it may have been removed meanwhile. */
const stillWaiting = (id: string) =>
  and(eq(recipeDrafts.id, id), eq(recipeDrafts.batchState, 'waiting'));

export function finishReading(
  db: AppDb,
  id: string,
  { title, payload }: { title: string; payload: string },
  now: number = Date.now(),
): void {
  db.update(recipeDrafts)
    .set({ title, payload, batchState: 'read', batchProblem: null, updatedAt: now })
    .where(stillWaiting(id))
    .run();
}

export function failReading(db: AppDb, id: string, problem: string): void {
  db.update(recipeDrafts)
    .set({ batchState: 'failed', batchProblem: problem })
    .where(stillWaiting(id))
    .run();
}

export function readAgain(db: AppDb, id: string): void {
  db.update(recipeDrafts)
    .set({ batchState: 'waiting', batchProblem: null })
    .where(eq(recipeDrafts.id, id))
    .run();
}
