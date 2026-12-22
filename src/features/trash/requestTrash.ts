// Asking to delete. Every screen calls `requestTrash`; the one `TrashHost` under the app asks,
// moves the things to the recycle bin and offers "Undo", also after the screen was closed.
import type { TrashKind } from '@/db/schema/types';

export type TrashRequest = {
  kind: TrashKind;
  ids: readonly string[];
  /** Things of another kind deleted in the same go. */
  also?: { kind: TrashKind; ids: readonly string[] };
  /** Name of the one thing, for the question. Several things are counted instead. */
  name?: string;
  /** What else the user should know before deciding. */
  note?: string;
  /** Runs once the things are in the bin (close the screen, end the selection). */
  onDone?: () => void;
};

export const trashCount = ({ ids, also }: TrashRequest) => ids.length + (also?.ids.length ?? 0);

type Listener = (request: TrashRequest) => void;
let listener: Listener | null = null;

export function requestTrash(request: TrashRequest): void {
  if (trashCount(request) > 0) listener?.(request);
}

export function onTrashRequest(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}
