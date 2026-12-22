// Ingredients that exist in several variants in the library, and which one a recipe most
// likely means when it only says the family ("Pecorino"). The choice follows the dish and
// where it comes from; the other likely variant is kept as an alternative ("or"). Nothing
// here creates ingredients: every id is one the library already has.
export type VariantFamily = {
  /** The family word as the recipe writes it, normalized: "pecorino". */
  word: string;
  options: readonly {
    id: string;
    /** Normalized fragments of the dish name, cuisine or place that point to this variant. */
    hints: readonly string[];
    /** Offered as "or ..." next to it. */
    alternatives: readonly string[];
  }[];
  /** Nothing points anywhere: the first is used, the rest are alternatives (A or B). */
  fallback: readonly string[];
};

export const VARIANT_FAMILIES: readonly VariantFamily[] = [
  {
    word: 'pecorino',
    options: [
      {
        id: 'pecorino_romano',
        hints: ['roma', 'rome', 'lazio', 'latium', 'cacio', 'carbonara', 'amatrician', 'gricia'],
        alternatives: ['pecorino_sardo'],
      },
      {
        id: 'pecorino_sardo',
        hints: ['sard', 'culurgion', 'malloreddus', 'fregola'],
        alternatives: ['pecorino_romano'],
      },
      {
        id: 'pecorino_toscano_stagionato',
        hints: ['tosc', 'pienza', 'florence', 'firenze', 'cacio e pere'],
        alternatives: ['pecorino_romano'],
      },
      { id: 'pecorino_siciliano', hints: ['sicil'], alternatives: ['pecorino_romano'] },
    ],
    fallback: ['pecorino_romano', 'pecorino_sardo'],
  },
];

export type VariantChoice = { id: string; alternatives: string[] };

/**
 * The variant for a family word, from the words describing the dish (title, local name,
 * cuisine, origin, tags; normalized). `available` limits the answer to ingredients the
 * library has. Null when the word is no family.
 */
export function chooseVariant(
  word: string,
  dishText: string,
  available: ReadonlySet<string>,
): VariantChoice | null {
  const family = VARIANT_FAMILIES.find((item) => item.word === word);
  if (!family) return null;
  const pick = family.options.find(
    (option) => available.has(option.id) && option.hints.some((hint) => dishText.includes(hint)),
  );
  if (pick) {
    return { id: pick.id, alternatives: pick.alternatives.filter((id) => available.has(id)) };
  }
  const [first, ...rest] = family.fallback.filter((id) => available.has(id));
  return first ? { id: first, alternatives: rest } : null;
}
