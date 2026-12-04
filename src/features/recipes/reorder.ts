// Position maths for the reorder sheet. Worklets, so the drag can call them on the UI
// thread; plain functions everywhere else.

/** Copy of the list with the item at `from` moved to `to`. Out-of-range indexes are clamped. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  'worklet';
  const result = list.slice();
  if (from < 0 || from >= list.length) return result;
  const target = Math.max(0, Math.min(list.length - 1, to));
  const [item] = result.splice(from, 1);
  result.splice(target, 0, item as T);
  return result;
}

/**
 * Index the row at `from` lands on after moving `dy` points. Rows are stacked with
 * `gap` points between them; the dragged row passes another row once its centre
 * crosses that row's middle.
 */
export function targetIndex(
  heights: readonly number[],
  from: number,
  dy: number,
  gap: number,
): number {
  'worklet';
  if (from < 0 || from >= heights.length) return from;
  let top = 0;
  let centre = 0;
  const middles: number[] = [];
  for (let i = 0; i < heights.length; i++) {
    const height = heights[i] ?? 0;
    middles.push(top + height / 2);
    if (i === from) centre = top + height / 2 + dy;
    top += height + gap;
  }
  let target = from;
  for (let i = 0; i < middles.length; i++) {
    const middle = middles[i] ?? 0;
    if (i > from && middle < centre) target++;
    if (i < from && middle > centre) target--;
  }
  return target;
}

/**
 * How far the row at `index` slides while the row at `from` hovers over `to`: rows
 * between them make room for the dragged row (its height plus the gap).
 */
export function shiftFor(index: number, from: number, to: number, room: number): number {
  'worklet';
  if (from < to && index > from && index <= to) return -room;
  if (to < from && index >= to && index < from) return room;
  return 0;
}

/**
 * Scroll speed in points per frame while the finger is near an edge of the list:
 * negative near the top, positive near the bottom, zero elsewhere. Faster the closer
 * the finger is to the edge.
 */
export function edgeScrollSpeed(
  fingerY: number,
  viewportHeight: number,
  edge: number,
  maxSpeed: number,
): number {
  'worklet';
  if (viewportHeight <= 0 || edge <= 0) return 0;
  if (fingerY < edge) return -maxSpeed * Math.min(1, (edge - fingerY) / edge);
  const fromBottom = viewportHeight - fingerY;
  if (fromBottom < edge) return maxSpeed * Math.min(1, (edge - fromBottom) / edge);
  return 0;
}
