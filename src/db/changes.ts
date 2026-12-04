import type { Logger } from 'drizzle-orm';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as schema from './schema/tables';

type ChangeListener = (changed: ReadonlySet<string>) => void;

type Tracked<T> = {
  value: T;
  /** SQL table names the computation read. */
  tables: ReadonlySet<string>;
  /** Change counter when the computation ran; newer writes make it stale. */
  computedAt: number;
};

// First table after INSERT [OR ...] INTO, UPDATE [OR ...] or DELETE FROM.
const WRITE_PATTERN =
  /^\s*(?:insert(?:\s+or\s+\w+)?\s+into|update(?:\s+or\s+\w+)?|delete\s+from)\s+"?(\w+)"?/i;
const QUOTED_IDENTIFIER = /"(\w+)"/g;

/**
 * Knows which tables each read touched and which tables each write changed, so
 * queries re-run only when one of their own tables changes (docs/ENGINEERING.md 4 A).
 *
 * It listens to every SQL statement through Drizzle's logger: reads are the quoted
 * table names in SELECTs, writes are the target of INSERT, UPDATE and DELETE. Deletes
 * also mark the tables whose foreign keys cascade from the target.
 */
export class ChangeTracker {
  private readonly versions = new Map<string, number>();
  private readonly pending = new Set<string>();
  private readonly listeners = new Set<ChangeListener>();
  private readonly readCollectors: Set<string>[] = [];
  private readonly cache = new Map<string, Tracked<unknown>>();
  private counter = 0;
  private flushQueued = false;

  constructor(
    private readonly knownTables: ReadonlySet<string>,
    private readonly cascades: ReadonlyMap<string, readonly string[]>,
  ) {}

  readonly logger: Logger = {
    logQuery: (query: string) => this.observe(query),
  };

  /** Records one SQL statement. Public for tests; the app feeds it via `logger`. */
  observe(query: string): void {
    const table = WRITE_PATTERN.exec(query)?.[1];
    if (table) {
      const isDelete = /^\s*delete/i.test(query);
      this.markChanged(isDelete ? this.withCascades(table) : [table]);
      return;
    }
    if (this.readCollectors.length === 0) return;
    for (const match of query.matchAll(QUOTED_IDENTIFIER)) {
      const name = match[1];
      if (!name || !this.knownTables.has(name)) continue;
      for (const collector of this.readCollectors) collector.add(name);
    }
  }

  /** Runs a read and returns its value together with the tables it touched. */
  track<T>(read: () => T): Tracked<T> {
    const tables = new Set<string>();
    const computedAt = this.counter;
    this.readCollectors.push(tables);
    try {
      return { value: read(), tables, computedAt };
    } finally {
      this.readCollectors.pop();
    }
  }

  /**
   * Like `track`, but shares the result between all callers with the same key until
   * one of its tables changes. For reference data (terms, places, ingredients, diets).
   */
  cached<T>(key: string, read: () => T): Tracked<T> {
    const hit = this.cache.get(key) as Tracked<T> | undefined;
    if (hit && !this.isStale(hit)) return hit;
    const fresh = this.track(read);
    this.cache.set(key, fresh);
    return fresh;
  }

  /** True when a table the result read changed after it was computed. */
  isStale(result: Pick<Tracked<unknown>, 'tables' | 'computedAt'>): boolean {
    for (const table of result.tables) {
      if ((this.versions.get(table) ?? 0) > result.computedAt) return true;
    }
    return false;
  }

  /** Marks tables as changed; listeners hear about it on the next flush. */
  markChanged(tables: Iterable<string>): void {
    this.counter += 1;
    for (const table of tables) {
      this.versions.set(table, this.counter);
      this.pending.add(table);
    }
    this.queueFlush();
  }

  /** Marks every table as changed, e.g. after a restore. */
  markAllChanged(): void {
    this.markChanged(this.knownTables);
  }

  /** Notifies listeners about pending changes now instead of in a microtask. */
  flush(): void {
    if (this.pending.size === 0) return;
    const changed = new Set(this.pending);
    this.pending.clear();
    for (const listener of [...this.listeners]) listener(changed);
  }

  subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private queueFlush(): void {
    if (this.flushQueued) return;
    this.flushQueued = true;
    queueMicrotask(() => {
      this.flushQueued = false;
      this.flush();
    });
  }

  private withCascades(table: string): string[] {
    const result = new Set<string>([table]);
    const queue = [table];
    while (queue.length > 0) {
      const current = queue.pop() as string;
      for (const child of this.cascades.get(current) ?? []) {
        if (result.has(child)) continue;
        result.add(child);
        queue.push(child);
      }
    }
    return [...result];
  }
}

function isTable(value: unknown): value is SQLiteTable {
  if (typeof value !== 'object' || value === null) return false;
  try {
    getTableConfig(value as SQLiteTable);
    return true;
  } catch {
    return false;
  }
}

/** A tracker that knows the app schema's tables and delete cascades. */
export function createChangeTracker(): ChangeTracker {
  const tables = Object.values(schema).filter(isTable);
  const names = new Set<string>();
  const cascades = new Map<string, string[]>();
  for (const table of tables) {
    const config = getTableConfig(table);
    names.add(config.name);
    for (const foreignKey of config.foreignKeys) {
      if (foreignKey.onDelete !== 'cascade' && foreignKey.onDelete !== 'set null') continue;
      const parent = getTableConfig(foreignKey.reference().foreignTable).name;
      cascades.set(parent, [...(cascades.get(parent) ?? []), config.name]);
    }
  }
  return new ChangeTracker(names, cascades);
}

const trackers = new WeakMap<object, ChangeTracker>();

/** Links a database to the tracker its logger feeds. */
export function registerTracker(db: object, tracker: ChangeTracker): void {
  trackers.set(db, tracker);
}

export function trackerFor(db: object): ChangeTracker | undefined {
  return trackers.get(db);
}
