import { markSent, waitingFeedback } from '@/db/repositories/feedback';
import type { AppDb } from '@/db/types';
import { sendFeedbackToProject } from '@/features/import/ai/aiClient';
import { feedbackSendSchema } from '@/features/import/ai/feedback';

type Mutate = <T>(mutation: (db: AppDb) => T) => T;

let running: Promise<void> | null = null;

/**
 * Sends what was confirmed, one after the other. Stops at the first that does not get through; it
 * is tried again later. The page and the watcher may both ask: it runs once.
 */
export function deliverFeedback(db: AppDb, mutate: Mutate): Promise<void> {
  running ??= deliver(db, mutate).finally(() => {
    running = null;
  });
  return running;
}

async function deliver(db: AppDb, mutate: Mutate): Promise<void> {
  for (const row of waitingFeedback(db)) {
    const send = readPayload(row.id, row.payload);
    if (!send) continue;
    const result = await sendFeedbackToProject(send);
    if (!result.ok) return;
    mutate((base) => markSent(base, row.id, result.number));
  }
}

function readPayload(id: string, payload: string) {
  try {
    return feedbackSendSchema.safeParse({ ...JSON.parse(payload), id }).data ?? null;
  } catch {
    return null;
  }
}
