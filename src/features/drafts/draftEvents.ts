// What screens tell the one `DraftHost` under the app, so a message or a question outlives the
// screen it is about.
export type DraftEvent =
  /** A screen was left with work that is not saved. */
  | { type: 'kept'; id: string }
  /** The draft is being worked on again. */
  | { type: 'opened'; id: string }
  /** The user wants to throw it away: the host asks first. */
  | { type: 'discard'; id: string; onDone?: () => void };

type Listener = (event: DraftEvent) => void;
let listener: Listener | null = null;

export function tellDrafts(event: DraftEvent): void {
  listener?.(event);
}

export function onDraftEvent(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}
