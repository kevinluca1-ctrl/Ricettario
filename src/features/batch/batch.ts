// Several recipes at once (docs/adr/0041): collect up to ten, let the app read them one after the
// other, then check and save each. Pure; the rows are drafts (db/repositories/batch.ts).
import type { DraftRow } from '@/db/repositories/drafts';
import { readPayload, writePayload, type SourceWork } from '@/features/drafts/draftPayload';
import { findUrl } from '@/features/import/urlImport';

/** Most recipes at once: about as many as somebody checks in one go. */
export const MAX_RECIPES = 10;

export type Collected = Pick<SourceWork, 'pages' | 'link'>;
export type BatchRow = Pick<DraftRow, 'id' | 'batchState' | 'payload'>;

/** `questions` and `ready` can be checked and saved; `reading` is the one the reader has now. */
export type RecipeState = 'collecting' | 'waiting' | 'reading' | 'questions' | 'ready' | 'failed';

const EMPTY: SourceWork = {
  name: '',
  spoken: '',
  pages: [],
  link: '',
  keepScans: true,
  useCover: false,
  useStepPhotos: false,
  translated: false,
  recipe: null,
  aiFields: [],
  questions: 0,
};

/** What a collected recipe holds: the photos of its pages, or its link. */
export function collectedPayload(work: Collected & Partial<SourceWork>): string {
  return writePayload({
    source: { ...EMPTY, ...work },
    files: work.pages.map((page) => page.path),
  });
}

export function workOf(payload: string): SourceWork {
  return readPayload(payload).source ?? EMPTY;
}

/** Every web address in a pasted text, once. */
export function linksIn(text: string): string[] {
  const found = (text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? []).flatMap((word) => {
    const url = findUrl(word);
    return url ? [url] : [];
  });
  return [...new Set(found)];
}

export function stateOf(row: BatchRow, readingId: string | null): RecipeState {
  const { recipe, questions } = workOf(row.payload);
  if (recipe) return questions > 0 ? 'questions' : 'ready';
  if (row.batchState === 'waiting') return row.id === readingId ? 'reading' : 'waiting';
  return row.batchState === 'collecting' ? 'collecting' : 'failed';
}

const canBeChecked = (row: BatchRow) => workOf(row.payload).recipe !== null;

/** The one to check after `id` (null: the first), or null when no other is left. */
export function nextToCheck(rows: readonly BatchRow[], id: string | null): string | null {
  const at = rows.findIndex((row) => row.id === id);
  const others = [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))];
  return others.find(canBeChecked)?.id ?? null;
}

/** For the check of one of them: which comes next, and how many. Null for a single recipe. */
export type Place = { next: string | null; left: number };
export function placeOf(rows: readonly BatchRow[], id: string): Place | null {
  if (!rows.some((row) => row.id === id)) return null;
  const left = rows.filter((row) => row.id !== id && canBeChecked(row)).length;
  return { next: nextToCheck(rows, id), left };
}

export function batchCounts(rows: readonly BatchRow[], readingId: string | null) {
  const states = rows.map((row) => stateOf(row, readingId));
  const count = (...wanted: RecipeState[]) =>
    states.filter((state) => wanted.includes(state)).length;
  return {
    all: rows.length,
    collecting: count('collecting'),
    toCheck: count('ready', 'questions'),
    /** Not read yet. */
    open: count('waiting', 'reading'),
    failed: count('failed'),
  };
}
