// The sections of the Discover tab, in the user's order. Pure.
export const DISCOVER_SECTIONS = ['tonight', 'home', 'season', 'collections', 'atlas'] as const;
export type DiscoverSection = (typeof DISCOVER_SECTIONS)[number];

/** Every section once: the user's order first; one that is new in the app comes at its usual place. */
export function orderSections(stored: readonly string[]): DiscoverSection[] {
  const order = [...new Set(stored)].flatMap(
    (id) => DISCOVER_SECTIONS.find((section) => section === id) ?? [],
  );
  DISCOVER_SECTIONS.forEach((section, index) => {
    if (!order.includes(section)) order.splice(index, 0, section);
  });
  return order;
}

/** `size` items starting at page `page`, going round when the list ends. */
export function pageOf<T>(items: readonly T[], page: number, size: number): T[] {
  const pages = Math.ceil(items.length / size);
  if (pages <= 1) return [...items];
  const start = (page % pages) * size;
  return items.slice(start, start + size);
}
