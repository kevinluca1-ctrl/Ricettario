// What can stand in for a missing food in most recipes (Phase 6). A short hand-kept list, not an
// AI: every group holds foods that swap one for one without changing how the dish is made.
// Which of them is offered is decided by what is at home and by the diets the recipe fits. Pure.
const GROUPS: readonly (readonly string[])[] = [
  ['onion', 'red_onion', 'shallot', 'spring_onion', 'leek'],
  ['tomato', 'cherry_tomato'],
  ['canned_tomatoes', 'tomato_passata'],
  ['spinach', 'chard'],
  ['kale', 'black_kale', 'savoy_cabbage'],
  ['lettuce', 'iceberg_lettuce', 'lambs_lettuce'],
  ['arugula', 'lambs_lettuce', 'radicchio'],
  ['lemon', 'lime'],
  ['orange', 'mandarin'],
  ['mushroom', 'chanterelle', 'porcini', 'oyster_mushroom', 'shiitake'],
  ['thyme', 'oregano', 'marjoram'],
  ['butter', 'clarified_butter', 'margarine'],
  ['olive_oil', 'extra_virgin_olive_oil', 'rapeseed_oil', 'sunflower_oil', 'vegetable_oil'],
  ['cream', 'creme_fraiche', 'mascarpone'],
  ['sour_cream', 'creme_fraiche', 'yogurt', 'greek_yogurt'],
  ['yogurt', 'greek_yogurt'],
  ['quark', 'ricotta', 'greek_yogurt'],
  ['ricotta', 'cream_cheese', 'cottage_cheese'],
  [
    'parmigiano',
    'parmigiano_24',
    'parmigiano_36',
    'grana_padano',
    'pecorino_romano',
    'pecorino_sardo',
    'hard_cheese',
  ],
  ['mozzarella', 'buffalo_mozzarella', 'fior_di_latte', 'bocconcini'],
  ['scamorza', 'provola', 'provolone', 'mozzarella_low_moisture'],
  ['emmental', 'gruyere', 'bergkaese', 'gouda', 'cheddar', 'edam'],
  ['feta', 'white_brine_cheese'],
  ['guanciale', 'pancetta', 'bacon', 'speck'],
  ['ham', 'cooked_ham'],
  ['prosciutto_crudo', 'speck'],
  ['minced_meat', 'mixed_minced', 'beef_minced', 'pork_minced', 'lamb_minced'],
  ['chicken_breast', 'turkey_breast'],
  ['cod', 'sea_bass', 'sea_bream'],
  ['mussels', 'clams'],
  ['spaghetti', 'linguine', 'bucatini', 'pasta'],
  ['penne', 'rigatoni', 'fusilli', 'farfalle', 'macaroni', 'conchiglie', 'short_pasta', 'pasta'],
  ['tagliatelle', 'pappardelle'],
  ['flour_405', 'flour_00', 'flour_550', 'flour_spelt'],
  ['rice_long', 'rice_basmati', 'jasmine_rice'],
  ['rice_arborio', 'sushi_rice', 'pudding_rice'],
  ['rice_noodles', 'rice_vermicelli', 'glass_noodles'],
  ['farro', 'barley'],
  ['couscous', 'bulgur'],
  ['cannellini_beans', 'borlotti_beans', 'kidney_beans', 'chickpeas'],
  ['cannellini_beans', 'white_beans', 'lima_beans', 'giant_beans'],
  ['kidney_beans', 'black_beans', 'pinto_beans', 'black_eyed_peas'],
  ['chili_pepper', 'green_chili', 'jalapeno'],
  ['soy_sauce', 'tamari'],
  ['walnuts', 'hazelnuts'],
  ['sugar', 'brown_sugar'],
  ['brown_sugar', 'palm_sugar', 'jaggery', 'panela', 'coconut_sugar'],
  ['honey', 'maple_syrup', 'agave_syrup'],
  ['wine_vinegar', 'apple_cider_vinegar', 'rice_vinegar'],
  ['cornstarch', 'potato_starch', 'tapioca_starch'],
  ['fresh_yeast', 'dry_yeast'],
  ['vegetable_stock', 'chicken_stock', 'beef_stock', 'stock_cube'],
];

/** Yeast and stock cubes swap by kind, not by weight: the amount has to be looked up. */
const OTHER_AMOUNT = new Set(['fresh_yeast', 'dry_yeast', 'stock_cube']);

export type FoodTraits = { flags: readonly string[]; allergens: readonly string[] };

export type SwapRules = {
  /** What the diets this recipe fits leave out ("meat", "dairy"). */
  excludedFlags: ReadonlySet<string>;
  /** Allergens the recipe has anyway; a swap never brings in another one. */
  allergens: ReadonlySet<string>;
  traitsOf: (id: string) => FoodTraits | null;
};

export type Swap = { ingredientId: string; sameAmount: boolean };

/** Foods at home that can stand in for `missing`, best first. */
export function swapsAtHome(
  missing: string,
  atHome: ReadonlySet<string>,
  rules: SwapRules,
): Swap[] {
  const found: Swap[] = [];
  for (const group of GROUPS) {
    if (!group.includes(missing)) continue;
    for (const id of group) {
      if (id === missing || !atHome.has(id) || found.some((swap) => swap.ingredientId === id)) {
        continue;
      }
      const traits = rules.traitsOf(id);
      if (!traits) continue;
      if (traits.flags.some((flag) => rules.excludedFlags.has(flag))) continue;
      if (traits.allergens.some((allergen) => !rules.allergens.has(allergen))) continue;
      found.push({
        ingredientId: id,
        sameAmount: !OTHER_AMOUNT.has(id) && !OTHER_AMOUNT.has(missing),
      });
    }
  }
  return found;
}

/** For the test that every id exists in the library. */
export const SWAP_GROUPS = GROUPS;
