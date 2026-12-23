import { spacing } from '@/theme';

/** Average width of a letter of the label (14 px, semibold), measured with German labels. */
const LETTER = 7.6;
const ICON = 18 + 6;

/**
 * Whether the choices go below each other: with a large system font or on a narrow phone, the
 * longest word would not fit into its share of the row. Labels of several words may wrap.
 */
export function stackSegments(
  options: readonly { label: string; icon?: string }[],
  /** The width of the track, 0 before it is known. */
  width: number,
  fontScale: number,
): boolean {
  if (width <= 0) return false;
  const room = (width - 2 * spacing.xs) / options.length - 2 * spacing.xs;
  return options.some(({ label, icon }) => {
    const longest = Math.max(...label.split(/\s+/).map((word) => word.length));
    return longest * LETTER * fontScale + (icon ? ICON : 0) > room;
  });
}
