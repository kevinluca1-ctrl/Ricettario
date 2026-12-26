// Feedback given with this phone (docs/adr/0042): kept from the first word on, sent only after the
// person has read it, and followed until it is done.
import { and, asc, desc, eq, isNotNull, isNull, ne, or } from 'drizzle-orm';

import { feedback } from '../schema/tables';
import type { FeedbackStatus } from '../schema/types';
import type { AppDb } from '../types';

export type FeedbackRow = typeof feedback.$inferSelect;

/** What is being said and not confirmed yet. */
export function feedbackDraft(db: AppDb): FeedbackRow | null {
  return (
    db
      .select()
      .from(feedback)
      .where(eq(feedback.status, 'draft'))
      .orderBy(desc(feedback.updatedAt))
      .get() ?? null
  );
}

/** Written while the person speaks or types; without words there is nothing to keep. */
export function keepSaid(
  db: AppDb,
  { id, said, page }: { id: string; said: string; page: string | null },
  now: number = Date.now(),
): void {
  const mine = and(eq(feedback.id, id), eq(feedback.status, 'draft'));
  if (said.trim() === '') {
    db.delete(feedback).where(mine).run();
    return;
  }
  db.insert(feedback)
    .values({ id, said, page, status: 'draft', createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: feedback.id,
      set: { said, page, updatedAt: now },
      setWhere: eq(feedback.status, 'draft'),
    })
    .run();
}

/** The person has read it: from here on it goes out by itself. */
export function confirmFeedback(
  db: AppDb,
  id: string,
  { title, payload }: { title: string; payload: string },
  now: number = Date.now(),
): void {
  db.update(feedback)
    .set({ status: 'confirmed', title, payload, updatedAt: now })
    .where(eq(feedback.id, id))
    .run();
}

/** Confirmed and not sent, the oldest first. */
export function waitingFeedback(db: AppDb): FeedbackRow[] {
  return db
    .select()
    .from(feedback)
    .where(eq(feedback.status, 'confirmed'))
    .orderBy(asc(feedback.createdAt))
    .all();
}

export function markSent(db: AppDb, id: string, issue: number, now: number = Date.now()): void {
  db.update(feedback)
    .set({ status: 'sent', issue, updatedAt: now })
    .where(eq(feedback.id, id))
    .run();
}

/** Sent, and nobody knows yet in which version it is done. */
export function openFeedback(db: AppDb): FeedbackRow[] {
  return db
    .select()
    .from(feedback)
    .where(
      and(
        isNotNull(feedback.issue),
        or(eq(feedback.status, 'sent'), and(eq(feedback.status, 'done'), isNull(feedback.version))),
      ),
    )
    .all();
}

export type Progress = {
  status: Extract<FeedbackStatus, 'sent' | 'done' | 'declined'>;
  version: string | null;
};

export function setProgress(db: AppDb, id: string, { status, version }: Progress): void {
  db.update(feedback).set({ status, version }).where(eq(feedback.id, id)).run();
}

/** Done in a version, and the app has not said so yet. */
export function finishedNews(db: AppDb): FeedbackRow[] {
  return db
    .select()
    .from(feedback)
    .where(and(eq(feedback.status, 'done'), isNotNull(feedback.version), eq(feedback.told, false)))
    .all();
}

export function markTold(db: AppDb, id: string): void {
  db.update(feedback).set({ told: true }).where(eq(feedback.id, id)).run();
}

/** Everything that was confirmed, the newest first. */
export function listFeedback(db: AppDb): FeedbackRow[] {
  return db
    .select()
    .from(feedback)
    .where(ne(feedback.status, 'draft'))
    .orderBy(desc(feedback.createdAt))
    .all();
}
