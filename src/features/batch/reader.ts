// Reads the waiting recipes one after the other (docs/adr/0041). Knows nothing of the database or
// the network: what it needs is handed in.
import type { AiError } from '@/features/import/ai/aiClient';
import type { UrlImportError } from '@/features/import/urlImport';

export type ReadProblem = UrlImportError | AiError | 'unreadable';
export type Outcome<T> = { ok: true; recipe: T } | { ok: false; problem: ReadProblem };

/** `paused`: why it waits; it goes on by itself. */
export type ReaderState = { reading: string | null; paused: ReadProblem | null };

type Deps<Row, T> = {
  waiting: () => readonly Row[];
  read: (row: Row) => Promise<Outcome<T>>;
  onRead: (row: Row, recipe: T) => void;
  onFailed: (row: Row, problem: ReadProblem) => void;
  onState: (state: ReaderState) => void;
};

const SOON = 30_000;
/** These pass: after a while it is worth another try. */
const PAUSES: Partial<Record<ReadProblem, number>> = {
  ai_offline: SOON,
  ai_busy: SOON,
  offline: SOON,
  ai_limit: 10 * 60_000,
};
/** A page that does not answer, or an AI that stays busy: then the user decides. */
const MOST_TRIES = 5;
const NEVER_GIVES_UP: readonly ReadProblem[] = ['ai_offline', 'ai_limit'];

export class BatchReader<Row extends { id: string }, T> {
  private running = false;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly tries = new Map<string, number>();

  constructor(private readonly deps: Deps<Row, T>) {}

  /** Starts reading, or goes on at once when it was waiting for better times. */
  readonly start = () => {
    this.stopped = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.running) void this.run();
  };

  readonly stop = () => {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  };

  private async run() {
    this.running = true;
    /** Had their turn in this round, without luck. */
    const later = new Map<string, ReadProblem>();
    let paused: ReadProblem | null = null;
    while (!this.stopped && paused !== 'ai_offline') {
      const row = this.deps.waiting().find(({ id }) => !later.has(id));
      if (!row) break;
      this.deps.onState({ reading: row.id, paused: null });
      const outcome = await this.deps
        .read(row)
        .catch((): Outcome<T> => ({ ok: false, problem: 'unreadable' }));
      if (this.stopped) break;
      if (outcome.ok) this.deps.onRead(row, outcome.recipe);
      else if (this.triesAgain(row.id, outcome.problem)) {
        paused = outcome.problem;
        later.set(row.id, outcome.problem);
      } else this.deps.onFailed(row, outcome.problem);
    }
    this.running = false;
    if (this.stopped) return;
    this.deps.onState({ reading: null, paused });
    if (paused) this.timer = setTimeout(this.start, PAUSES[paused]);
  }

  private triesAgain(id: string, problem: ReadProblem): boolean {
    if (PAUSES[problem] === undefined) return false;
    if (NEVER_GIVES_UP.includes(problem)) return true;
    const tries = (this.tries.get(id) ?? 0) + 1;
    this.tries.set(id, tries);
    if (tries < MOST_TRIES) return true;
    // Asked to try again, it starts to count anew.
    this.tries.delete(id);
    return false;
  }
}
