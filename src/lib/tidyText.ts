// Extra spaces are taken out at the moment a text is saved (ADR-0027), never while it is typed.
// Pure.

/**
 * One space where there were several (or a tab), none at the start or end of a line or of the
 * whole text. Line breaks stay: a note may have paragraphs.
 */
export function tidyText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]{2,}|\t/g, ' ')
    .replace(/[^\S\n]*\n[^\S\n]*/g, '\n')
    .trim();
}

/** The same for every text inside a stored value: names per language, lists of alternatives. */
export function tidyValue<T>(value: T): T {
  return tidyUnknown(value, false) as T;
}

/** Also tidies the keys, for a map from a text of the recipe to its translation. */
export function tidyTextMap(map: Readonly<Record<string, string>>): Record<string, string> {
  return tidyUnknown(map, true) as Record<string, string>;
}

function tidyUnknown(value: unknown, keys: boolean): unknown {
  if (typeof value === 'string') return tidyText(value);
  if (Array.isArray(value)) return value.map((item) => tidyUnknown(item, keys));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        keys ? tidyText(key) : key,
        tidyUnknown(item, keys),
      ]),
    );
  }
  return value;
}
