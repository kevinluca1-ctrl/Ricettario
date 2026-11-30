// Diet flags, EU allergens, densities and piece weights for the seeded ingredients.
// Category rules first, then per-ingredient exceptions. Used by the nutrition and
// diet engines (docs/PLAN.md 6.6, 6.7); values are typical kitchen averages.
import type { Allergen, DietFlag } from '../schema/types';

export type IngredientProperties = {
  dietFlags: DietFlag[];
  allergens: Allergen[];
  /** g per ml, for spoons, cups and millilitres. */
  densityGPerMl: number | null;
  /** g of one piece in the ingredient's default count unit (or "pc"). Edible part. */
  avgUnitWeightG: number | null;
  /** Measured by volume: spoons and cups show ml, not grams. */
  isLiquid: boolean;
};

type PropertyRule = {
  flags?: DietFlag[];
  allergens?: Allergen[];
  density?: number;
  piece?: number;
};

const ANIMAL_MEAT: DietFlag[] = ['animal_origin', 'meat'];
const DAIRY: DietFlag[] = ['animal_origin', 'dairy', 'lactose'];

const CATEGORY_RULES: Record<string, PropertyRule> = {
  dairy: { flags: DAIRY, allergens: ['milk'] },
  egg: { flags: ['animal_origin', 'egg'], allergens: ['eggs'] },
  meat: { flags: ANIMAL_MEAT },
  cured_meat: { flags: ANIMAL_MEAT },
  fish: { flags: ['animal_origin', 'fish'], allergens: ['fish'] },
  pasta: { flags: ['gluten'], allergens: ['gluten'] },
};

const GLUTEN: PropertyRule = { flags: ['gluten'], allergens: ['gluten'] };
const AGED_CHEESE: PropertyRule = { flags: ['animal_origin', 'dairy'], allergens: ['milk'] };
const TREE_NUT: PropertyRule = { allergens: ['nuts'] };
const SPICE = 0.5;
const DRIED_HERB = 0.2;

/** Per-ingredient values. `flags`/`allergens` here replace the category rule. */
const OVERRIDES: Record<string, PropertyRule> = {
  // vegetables: piece weights (edible part)
  onion: { piece: 150 },
  red_onion: { piece: 150 },
  shallot: { piece: 30 },
  spring_onion: { piece: 15 },
  garlic: { piece: 5 },
  leek: { piece: 200 },
  carrot: { piece: 80 },
  celery: { allergens: ['celery'], piece: 40 },
  celeriac: { allergens: ['celery'], piece: 600 },
  potato: { piece: 150 },
  sweet_potato: { piece: 250 },
  zucchini: { piece: 200 },
  eggplant: { piece: 300 },
  bell_pepper: { piece: 160 },
  chili_pepper: { piece: 15 },
  cucumber: { piece: 400 },
  fennel: { piece: 250 },
  kohlrabi: { piece: 300 },
  artichoke: { piece: 120 },
  radish: { piece: 10 },
  lettuce: { piece: 300 },
  radicchio: { piece: 250 },
  endive: { piece: 300 },
  avocado: { piece: 140 },
  capers: { density: 0.6 },
  olive_black: { density: 0.6 },
  olive_green: { density: 0.6 },
  // fruit
  lemon: { piece: 120 },
  lime: { piece: 70 },
  orange: { piece: 200 },
  mandarin: { piece: 80 },
  apple: { piece: 180 },
  pear: { piece: 180 },
  banana: { piece: 120 },
  peach: { piece: 150 },
  fig: { piece: 50 },
  mango: { piece: 300 },
  quince: { piece: 250 },
  pomegranate: { piece: 300 },
  raisins: { allergens: ['sulphites'], density: 0.65 },
  dried_apricots: { allergens: ['sulphites'] },
  candied_peel: { flags: ['added_sugar'] },
  // herbs (leaf, sprig, bunch)
  basil: { piece: 0.5 },
  sage: { piece: 0.5 },
  mint: { piece: 0.3 },
  bay_leaf: { piece: 0.2 },
  rosemary: { piece: 1 },
  thyme: { piece: 0.5 },
  tarragon: { piece: 1 },
  lovage: { piece: 1, allergens: [] },
  myrtle: { piece: 1 },
  parsley: { piece: 30, density: DRIED_HERB },
  dill: { piece: 20 },
  chives: { piece: 25 },
  coriander_leaves: { piece: 25 },
  oregano: { density: DRIED_HERB },
  marjoram: { density: DRIED_HERB },
  // spices
  salt: { density: 1.2 },
  coarse_salt: { density: 1.1 },
  black_pepper: { density: SPICE },
  white_pepper: { density: SPICE },
  chili_flakes: { density: 0.4 },
  paprika_sweet: { density: 0.46 },
  paprika_smoked: { density: 0.46 },
  nutmeg: { density: SPICE },
  cinnamon: { density: 0.56 },
  clove_spice: { piece: 0.1 },
  star_anise: { piece: 0.5 },
  anise_seed: { density: SPICE },
  fennel_seed: { density: SPICE },
  caraway: { density: SPICE },
  cumin: { density: 0.4 },
  coriander_seed: { density: 0.4 },
  juniper: { piece: 0.2 },
  allspice: { piece: 0.2 },
  cardamom: { piece: 0.2 },
  turmeric: { density: 0.6 },
  curry_powder: { density: 0.4, allergens: ['mustard', 'celery'] },
  vanilla_pod: { piece: 3 },
  vanilla_extract: { density: 0.95 },
  vanilla_sugar: { flags: ['added_sugar'], piece: 8 },
  mustard_seed: { allergens: ['mustard'], density: 0.6 },
  // dairy: aged hard cheeses are practically lactose-free
  parmigiano: { ...AGED_CHEESE, density: 0.4 },
  grana_padano: { ...AGED_CHEESE, density: 0.4 },
  pecorino_romano: { ...AGED_CHEESE, density: 0.4 },
  pecorino_sardo: { ...AGED_CHEESE, density: 0.4 },
  fiore_sardo: AGED_CHEESE,
  emmental: AGED_CHEESE,
  bergkaese: AGED_CHEESE,
  gouda: AGED_CHEESE,
  provolone: AGED_CHEESE,
  milk: { ...CATEGORY_RULES.dairy, density: 1.03 },
  buttermilk: { ...CATEGORY_RULES.dairy, density: 1.03 },
  cream: { ...CATEGORY_RULES.dairy, density: 1.0 },
  sour_cream: { ...CATEGORY_RULES.dairy, density: 1.0 },
  creme_fraiche: { ...CATEGORY_RULES.dairy, density: 1.0 },
  yogurt: { ...CATEGORY_RULES.dairy, density: 1.05 },
  greek_yogurt: { ...CATEGORY_RULES.dairy, density: 1.05 },
  quark: { ...CATEGORY_RULES.dairy, density: 1.05 },
  butter: { ...CATEGORY_RULES.dairy, density: 0.91 },
  clarified_butter: { ...AGED_CHEESE, density: 0.9 },
  // eggs: edible weight of a medium egg
  egg: { ...CATEGORY_RULES.egg, piece: 50 },
  egg_yolk: { ...CATEGORY_RULES.egg, piece: 18 },
  egg_white: { ...CATEGORY_RULES.egg, piece: 32 },
  // meat and fish pieces
  chicken_whole: { piece: 1300 },
  chicken_thigh: { piece: 150 },
  veal_shank: { piece: 400 },
  pork_chop: { piece: 200 },
  bratwurst: { piece: 100 },
  frankfurter: { piece: 50 },
  lard: { flags: ANIMAL_MEAT, density: 0.9 },
  anchovy: { piece: 15 },
  anchovy_fillet: { piece: 4 },
  shrimp: { flags: ['animal_origin', 'fish'], allergens: ['crustaceans'] },
  lobster: { flags: ['animal_origin', 'fish'], allergens: ['crustaceans'], piece: 600 },
  mussels: { flags: ['animal_origin', 'fish'], allergens: ['molluscs'] },
  clams: { flags: ['animal_origin', 'fish'], allergens: ['molluscs'] },
  squid: { flags: ['animal_origin', 'fish'], allergens: ['molluscs'] },
  octopus: { flags: ['animal_origin', 'fish'], allergens: ['molluscs'] },
  cuttlefish: { flags: ['animal_origin', 'fish'], allergens: ['molluscs'] },
  sea_urchin: { flags: ['animal_origin', 'fish'], allergens: [] },
  // grains: gluten unless naturally free
  flour_00: { ...GLUTEN, density: 0.53 },
  flour_405: { ...GLUTEN, density: 0.53 },
  flour_550: { ...GLUTEN, density: 0.53 },
  flour_wholewheat: { ...GLUTEN, density: 0.5 },
  flour_rye: { ...GLUTEN, density: 0.5 },
  flour_spelt: { ...GLUTEN, density: 0.5 },
  semolina: { ...GLUTEN, density: 0.65 },
  semolina_rimacinata: { ...GLUTEN, density: 0.6 },
  farro: GLUTEN,
  barley: GLUTEN,
  oats: { ...GLUTEN, density: 0.4 },
  couscous: { ...GLUTEN, density: 0.75 },
  fregola: { ...GLUTEN, density: 0.7 },
  bulgur: { ...GLUTEN, density: 0.75 },
  breadcrumbs: { ...GLUTEN, density: 0.45 },
  stale_bread: GLUTEN,
  bread: { ...GLUTEN, piece: 40 },
  bread_roll: { ...GLUTEN, piece: 60 },
  carasau: GLUTEN,
  cornmeal: { density: 0.7 },
  cornstarch: { density: 0.6 },
  potato_starch: { density: 0.7 },
  rice_arborio: { density: 0.85 },
  rice_long: { density: 0.85 },
  rice_basmati: { density: 0.85 },
  quinoa: { density: 0.75 },
  // egg pasta also contains egg
  tagliatelle: { flags: ['gluten', 'animal_origin', 'egg'], allergens: ['gluten', 'eggs'] },
  pappardelle: { flags: ['gluten', 'animal_origin', 'egg'], allergens: ['gluten', 'eggs'] },
  lasagne_sheets: { flags: ['gluten', 'animal_origin', 'egg'], allergens: ['gluten', 'eggs'] },
  egg_noodles: { flags: ['gluten', 'animal_origin', 'egg'], allergens: ['gluten', 'eggs'] },
  spaetzle: { flags: ['gluten', 'animal_origin', 'egg'], allergens: ['gluten', 'eggs'] },
  gnocchi: { ...GLUTEN },
  // legumes
  lentils: { density: 0.8 },
  split_peas: { density: 0.8 },
  chickpeas: { density: 0.8 },
  tofu: { allergens: ['soy'] },
  // nuts and seeds (pine nuts are not one of the EU "nuts")
  almonds: TREE_NUT,
  ground_almonds: { ...TREE_NUT, density: 0.4 },
  hazelnuts: TREE_NUT,
  walnuts: TREE_NUT,
  pistachios: TREE_NUT,
  sesame_seeds: { allergens: ['sesame'], density: 0.6 },
  sesame_oil: { allergens: ['sesame'], density: 0.92 },
  poppy_seeds: { density: 0.6 },
  peanuts: { allergens: ['peanuts'] },
  // fats and oils
  olive_oil: { density: 0.92 },
  extra_virgin_olive_oil: { density: 0.92 },
  sunflower_oil: { density: 0.92 },
  rapeseed_oil: { density: 0.92 },
  margarine: { density: 0.95 },
  // baking
  sugar: { flags: ['added_sugar'], density: 0.85 },
  brown_sugar: { flags: ['added_sugar'], density: 0.83 },
  powdered_sugar: { flags: ['added_sugar'], density: 0.56 },
  honey: { flags: ['animal_origin', 'honey', 'added_sugar'], density: 1.42 },
  corbezzolo_honey: { flags: ['animal_origin', 'honey', 'added_sugar'], density: 1.42 },
  maple_syrup: { flags: ['added_sugar'], density: 1.32 },
  sapa: { flags: ['added_sugar'], density: 1.3 },
  jam: { flags: ['added_sugar'], density: 1.3 },
  baking_powder: { density: 0.9 },
  baking_soda: { density: 1.1 },
  dry_yeast: { density: 0.6 },
  gelatin: { flags: ['animal_origin', 'meat'], piece: 2 },
  cocoa_powder: { density: 0.45 },
  dark_chocolate: { flags: ['added_sugar'] },
  milk_chocolate: {
    flags: ['added_sugar', 'animal_origin', 'dairy', 'lactose'],
    allergens: ['milk'],
  },
  white_chocolate: {
    flags: ['added_sugar', 'animal_origin', 'dairy', 'lactose'],
    allergens: ['milk'],
  },
  marzipan: { flags: ['added_sugar'], allergens: ['nuts'] },
  ladyfingers: {
    flags: ['gluten', 'animal_origin', 'egg', 'added_sugar'],
    allergens: ['gluten', 'eggs'],
    piece: 10,
  },
  puff_pastry: {
    flags: ['gluten', 'animal_origin', 'dairy', 'lactose'],
    allergens: ['gluten', 'milk'],
  },
  shortcrust_pastry: {
    flags: ['gluten', 'animal_origin', 'dairy', 'lactose', 'egg', 'added_sugar'],
    allergens: ['gluten', 'milk', 'eggs'],
  },
  sourdough_starter: GLUTEN,
  // condiments
  tomato_passata: { density: 1.03 },
  tomato_paste: { density: 1.1 },
  wine_vinegar: { allergens: ['sulphites'], density: 1.01 },
  balsamic_vinegar: { allergens: ['sulphites'], density: 1.2 },
  balsamic_cream: { flags: ['added_sugar'], allergens: ['sulphites'], density: 1.3 },
  apple_cider_vinegar: { density: 1.01 },
  mustard: { allergens: ['mustard'], density: 1.05 },
  mayonnaise: { flags: ['animal_origin', 'egg'], allergens: ['eggs', 'mustard'], density: 0.95 },
  ketchup: { flags: ['added_sugar'], density: 1.15 },
  soy_sauce: { flags: ['gluten'], allergens: ['soy', 'gluten'], density: 1.15 },
  worcestershire: { flags: ['animal_origin', 'fish'], allergens: ['fish'], density: 1.1 },
  pesto_genovese: { flags: ['animal_origin', 'dairy'], allergens: ['milk'], density: 1.0 },
  vegetable_stock: { allergens: ['celery'], density: 1.0 },
  chicken_stock: { flags: ANIMAL_MEAT, allergens: ['celery'], density: 1.0 },
  beef_stock: { flags: ANIMAL_MEAT, allergens: ['celery'], density: 1.0 },
  stock_cube: { allergens: ['celery'], piece: 10 },
  // drinks
  water: { density: 1.0 },
  sparkling_water: { density: 1.0 },
  white_wine: { allergens: ['sulphites'], density: 0.99 },
  red_wine: { allergens: ['sulphites'], density: 0.99 },
  vernaccia: { allergens: ['sulphites'], density: 0.99 },
  marsala: { allergens: ['sulphites'], flags: ['added_sugar'], density: 1.02 },
  beer: { flags: ['gluten'], allergens: ['gluten'], density: 1.01 },
  grappa: { density: 0.95 },
  rum: { density: 0.95 },
  myrtle_liqueur: { flags: ['added_sugar'], density: 1.05 },
  espresso: { density: 1.0 },
  apple_juice: { density: 1.04 },
  orange_juice: { density: 1.04 },
};

/** Ingredients usually measured by volume (liquids, syrups, thin sauces). */
const LIQUIDS = new Set([
  'milk',
  'buttermilk',
  'cream',
  'water',
  'sparkling_water',
  'olive_oil',
  'extra_virgin_olive_oil',
  'sunflower_oil',
  'rapeseed_oil',
  'sesame_oil',
  'wine_vinegar',
  'balsamic_vinegar',
  'apple_cider_vinegar',
  'balsamic_cream',
  'soy_sauce',
  'worcestershire',
  'vegetable_stock',
  'chicken_stock',
  'beef_stock',
  'white_wine',
  'red_wine',
  'vernaccia',
  'marsala',
  'beer',
  'grappa',
  'rum',
  'myrtle_liqueur',
  'espresso',
  'apple_juice',
  'orange_juice',
  'vanilla_extract',
  'honey',
  'corbezzolo_honey',
  'maple_syrup',
  'sapa',
  'tomato_passata',
]);

export function ingredientProperties(id: string, category: string): IngredientProperties {
  const rule = CATEGORY_RULES[category] ?? {};
  const own = OVERRIDES[id] ?? {};
  return {
    dietFlags: [...new Set(own.flags ?? rule.flags ?? [])],
    allergens: [...new Set(own.allergens ?? rule.allergens ?? [])],
    densityGPerMl: own.density ?? null,
    avgUnitWeightG: own.piece ?? null,
    isLiquid: LIQUIDS.has(id),
  };
}
