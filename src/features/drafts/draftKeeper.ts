/**
 * Writes unfinished work while someone types: at most once in `wait` milliseconds, and at once
 * when the app goes to the background or the screen closes (`flush`).
 */
export class DraftKeeper<T> {
  private waiting: { work: T } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private open = true;

  constructor(
    private readonly write: (work: T) => void,
    private readonly wait = 500,
  ) {}

  keep(work: T): void {
    if (!this.open) return;
    this.waiting = { work };
    this.timer ??= setTimeout(() => this.flush(), this.wait);
  }

  flush(): void {
    const { waiting } = this;
    this.forget();
    if (waiting) this.write(waiting.work);
  }

  /** What waits to be written is not wanted any more. */
  forget(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.waiting = null;
  }

  /** The work is saved: nothing is written from now on. */
  close(): void {
    this.forget();
    this.open = false;
  }
}
