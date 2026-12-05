// Suggestions learn from the user's own archive (docs/PLAN.md F58): the cuisines,
// courses and tags they use most come first, and new recipes start with their usual
// servings. Local only; pure functions over rows the caller reads.

/** What one own recipe tells about the user's habits. */
export type HabitRow = {
  cuisine: string | null;
  course: string | null;
  tags: readonly string[];
  servings: number;
};

export type HabitField = 'cuisine' | 'course' | 'tags';

export const USUAL_TERMS_LIMIT = 5;

function idsOf(row: HabitRow, field: HabitField): readonly string[] {
  if (field === 'tags') return row.tags;
  const id = row[field];
  return id ? [id] : [];
}

/**
 * Term ids of one field, most used first; ties keep the order first seen (the caller
 * passes newest recipes first, so recent habits win). Only terms used at least
 * `minUses` times count, so a single recipe does not make a habit.
 */
export function usualTerms(
  rows: readonly HabitRow[],
  field: HabitField,
  { limit = USUAL_TERMS_LIMIT, minUses = 2 }: { limit?: number; minUses?: number } = {},
): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const id of new Set(idsOf(row, field))) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= minUses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}

/** The servings most recipes have; ties go to the smaller number. Null without recipes. */
export function usualServings(rows: readonly HabitRow[]): number | null {
  const counts = new Map<number, number>();
  for (const { servings } of rows) {
    if (servings > 0) counts.set(servings, (counts.get(servings) ?? 0) + 1);
  }
  let best: [number, number] | null = null;
  for (const entry of counts) {
    if (!best || entry[1] > best[1] || (entry[1] === best[1] && entry[0] < best[0])) best = entry;
  }
  return best ? best[0] : null;
}
