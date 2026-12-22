// Which collections stand on the Discover tab: pinned ones, then what fits the month and the
// favourite cuisines, and the rest changes every week. No two tiles hold mostly the same dishes.
// Pure: the same week always gives the same tiles.
import type { CollectionRule } from './collections';

export const TILE_COUNT = 6;
const SEASONAL = 2;
const CUISINES = 2;
const MIN_ITEMS = 3;
const DAY = 24 * 60 * 60 * 1000;

/** Weeks since 1970, changing on Monday (1 January 1970 was a Thursday). */
export function weekOf(date: Date): number {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
  return Math.floor((day + 3) / 7);
}

function rank(id: string, week: number): number {
  let hash = 2166136261;
  for (const char of `${week}:${id}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  // The last characters alone would barely move the high bits.
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/** The two share more than half of the smaller one. */
export function overlaps(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const id of small) if (large.has(id)) shared += 1;
  return shared * 2 > small.size;
}

export type TileEntry = { rule: CollectionRule; items: ReadonlySet<string> };

export function pickTiles(
  entries: readonly TileEntry[],
  {
    month,
    week,
    pinned,
    hidden,
    favourites,
  }: {
    month: number;
    week: number;
    pinned: readonly string[];
    hidden: readonly string[];
    /** Favourite cuisines. With any, no other cuisine comes up by itself. */
    favourites: readonly string[];
  },
): TileEntry[] {
  const byId = new Map(entries.map((entry) => [entry.rule.id, entry]));
  const chosen = pinned.flatMap((id) => byId.get(id) ?? []);
  const pool = entries
    .filter(
      ({ rule, items }) =>
        rule.group !== 'mine' &&
        !pinned.includes(rule.id) &&
        !hidden.includes(rule.id) &&
        items.size >= MIN_ITEMS &&
        (!rule.months || rule.months.includes(month)) &&
        (rule.group !== 'cuisine' || favourites.length === 0 || favourites.includes(rule.id)),
    )
    .sort((a, b) => rank(a.rule.id, week) - rank(b.rule.id, week));

  const take = (from: readonly TileEntry[], most: number) => {
    let taken = 0;
    for (const entry of from) {
      if (taken >= most || chosen.length >= TILE_COUNT) return;
      if (chosen.some((other) => other === entry || overlaps(other.items, entry.items))) continue;
      chosen.push(entry);
      taken += 1;
    }
  };
  take(
    pool.filter(({ rule }) => rule.group === 'season'),
    SEASONAL,
  );
  take(
    pool.filter(({ rule }) => rule.group === 'cuisine'),
    CUISINES,
  );
  take(
    pool.filter(({ rule }) => rule.group === 'food' || rule.group === 'time'),
    TILE_COUNT,
  );
  take(pool, TILE_COUNT);
  return chosen;
}
