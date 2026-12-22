// F60: what another app shared into Ricettario (a link, text, a PDF or Word file, photos),
// as one request for the import screen. Pure, apart from the small hand-over store below.
import type { DraftRecipe } from './draft';
import { MAX_FILES } from './ai/extract';
import { documentKind } from './filePrep';
import { findUrl } from './urlImport';

export type SharedFile = { path: string; fileName?: string | null; mimeType?: string | null };
/** The parts of the share intent we use (expo-share-intent). */
export type ShareIntentLike = {
  text?: string | null;
  webUrl?: string | null;
  files?: readonly SharedFile[] | null;
};

export type SharedItem =
  | { kind: 'link'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'document'; path: string; name: string; mimeType: string | null }
  | { kind: 'photos'; paths: string[] }
  /** A draft made inside the app (e.g. from a recognised dish), ready for the review. */
  | { kind: 'draft'; draft: DraftRecipe }
  /** Opens "Start from a known recipe" with this search already run. */
  | { kind: 'mealSearch'; query: string };

const MIN_TEXT = 20;

function isImage(file: SharedFile): boolean {
  return (file.mimeType ?? '').startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(file.path);
}

/** Null when there is nothing the import can use (a video, an empty text). */
export function classifyShare(intent: ShareIntentLike | null | undefined): SharedItem | null {
  if (!intent) return null;
  const files = intent.files ?? [];
  const document = files.find((file) => documentKind(file.fileName ?? file.path, file.mimeType));
  if (document) {
    const name = document.fileName ?? document.path.split('/').pop() ?? 'file';
    return { kind: 'document', path: document.path, name, mimeType: document.mimeType ?? null };
  }
  const photos = files.filter(isImage).map((file) => file.path);
  if (photos.length > 0) return { kind: 'photos', paths: photos.slice(0, MAX_FILES) };
  const url = intent.webUrl ?? (intent.text ? findUrl(intent.text) : null);
  if (url && /^https?:\/\//i.test(url)) return { kind: 'link', url };
  const text = intent.text?.trim() ?? '';
  return text.length >= MIN_TEXT ? { kind: 'text', text } : null;
}

// ---- Hand-over from the share bridge (root layout) to the import screen ----

let pending: SharedItem | null = null;
const listeners = new Set<() => void>();

export function setPendingShare(item: SharedItem): void {
  pending = item;
  for (const listener of listeners) listener();
}

/** Takes the waiting share, once. */
export function takePendingShare(): SharedItem | null {
  const item = pending;
  pending = null;
  return item;
}

/** Called when a share arrives while the import screen is already open. */
export function onPendingShare(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
