// General food -> the specific foods that are one of it (docs/adr/0008). A recipe that asks for
// "onion" is satisfied by a red onion at home; the other way round it is only a suggestion.
const CHILDREN: Readonly<Record<string, readonly string[]>> = {
  onion: ['red_onion', 'shallot'],
  tomato: ['cherry_tomato'],
  salt: ['coarse_salt'],
  minced_meat: ['beef_minced', 'mixed_minced', 'pork_minced', 'lamb_minced'],
  chili_pepper: ['green_chili', 'thai_chili', 'jalapeno', 'habanero', 'scotch_bonnet'],
  vegetable_oil: ['sunflower_oil', 'rapeseed_oil', 'corn_oil'],
  ham: ['cooked_ham', 'prosciutto_crudo'],
  pasta: [
    'spaghetti',
    'linguine',
    'bucatini',
    'penne',
    'rigatoni',
    'fusilli',
    'orecchiette',
    'malloreddus',
    'tagliatelle',
    'pappardelle',
    'short_pasta',
    'macaroni',
    'farfalle',
    'conchiglie',
    'ditalini',
  ],
};

/** Specific food -> the general food it is one of. */
export const INGREDIENT_PARENTS: ReadonlyMap<string, string> = new Map(
  Object.entries(CHILDREN).flatMap(([parent, children]) =>
    children.map((child): [string, string] => [child, parent]),
  ),
);

export function childrenOf(id: string): readonly string[] {
  return CHILDREN[id] ?? [];
}
