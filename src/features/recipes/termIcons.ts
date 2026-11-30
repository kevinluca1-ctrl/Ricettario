// Icons for library terms. Material Community Icons names (checked by a test),
// flags as emoji for national cuisines. Custom terms fall back to their group icon.
import type { ApplianceGroup, TagGroup, TermKind } from '@/db/schema/types';

export type TermIcon = { kind: 'icon'; name: string } | { kind: 'emoji'; value: string };

const COURSE_ICONS: Record<string, string> = {
  starter: 'food-variant',
  soup: 'pot-steam-outline',
  first_course: 'noodles',
  main_course: 'food-steak',
  side_dish: 'carrot',
  salad: 'leaf',
  one_dish_meal: 'pot-mix-outline',
  dessert: 'ice-cream',
  cake_pastry: 'cake-variant-outline',
  cookies: 'cookie-outline',
  bread: 'baguette',
  pizza_savory_bakes: 'pizza',
  breakfast: 'coffee-outline',
  snack: 'food-croissant',
  sauce: 'soy-sauce',
  preserve: 'bottle-tonic-outline',
  drink: 'glass-wine',
};

/** National cuisines show the country's flag. */
const CUISINE_COUNTRIES: Record<string, string> = {
  italian: 'IT',
  german: 'DE',
  austrian: 'AT',
  swiss: 'CH',
  french: 'FR',
  spanish: 'ES',
  portuguese: 'PT',
  greek: 'GR',
  turkish: 'TR',
  british_irish: 'GB',
  persian: 'IR',
  indian: 'IN',
  chinese: 'CN',
  japanese: 'JP',
  korean: 'KR',
  thai: 'TH',
  vietnamese: 'VN',
  american: 'US',
  mexican: 'MX',
};

const CUISINE_ICONS: Record<string, string> = {
  mediterranean: 'waves',
  international: 'web',
  fusion: 'creation-outline',
};

const TAG_ICONS: Record<string, string> = {
  // effort
  quick: 'clock-fast',
  under_30_min: 'timer-outline',
  easy_weeknight: 'sofa-outline',
  make_ahead: 'calendar-clock',
  one_pot: 'pot-outline',
  sheet_pan: 'tray',
  no_cook: 'food-off-outline',
  batch_cooking: 'pot-mix-outline',
  freezer_friendly: 'snowflake',
  leftovers: 'recycle',
  budget: 'piggy-bank-outline',
  project: 'trophy-outline',
  // occasion
  family: 'account-group-outline',
  kids: 'human-male-child',
  guests: 'account-heart-outline',
  party_buffet: 'party-popper',
  picnic: 'basket-outline',
  lunchbox: 'bag-personal-outline',
  brunch: 'food-croissant',
  sunday_lunch: 'silverware-variant',
  romantic: 'heart-outline',
  gift: 'gift-outline',
  // technique
  baked: 'stove',
  roasted: 'stove',
  grilled: 'grill-outline',
  bbq: 'grill-outline',
  pan_fried: 'pot-outline',
  deep_fried: 'fire',
  braised: 'pot-steam-outline',
  slow_cooked: 'timer-sand',
  steamed: 'kettle-steam-outline',
  boiled: 'water-thermometer-outline',
  raw: 'leaf',
  fermented: 'bottle-tonic-outline',
  smoked: 'smoke',
  cured: 'clock-outline',
  pressure_cooker: 'pot-steam',
  air_fryer: 'air-filter',
  sous_vide: 'waves',
  yeast_dough: 'bread-slice-outline',
  sourdough: 'bread-slice',
  homemade_pasta: 'noodles',
  // character
  classic: 'star-outline',
  traditional: 'book-heart-outline',
  family_recipe: 'home-heart',
  comfort_food: 'sofa-outline',
  light: 'feather',
  hearty: 'weight',
  spicy: 'chili-hot',
  sweet_savory: 'scale-balance',
  fresh: 'flower-outline',
  street_food: 'truck-outline',
  festive: 'party-popper',
  rustic: 'pine-tree',
  elegant: 'diamond-stone',
  to_try: 'bookmark-outline',
  // main ingredient
  pasta: 'noodles',
  rice: 'rice',
  grains: 'barley',
  potatoes: 'food-variant',
  vegetables: 'carrot',
  legumes: 'seed',
  mushrooms: 'mushroom-outline',
  eggs: 'egg-outline',
  cheese: 'cheese',
  beef: 'cow',
  pork: 'pig',
  lamb_goat: 'sheep',
  poultry: 'food-drumstick-outline',
  game: 'pine-tree',
  fish: 'fish',
  seafood: 'fishbowl-outline',
  fruit: 'food-apple-outline',
  chocolate: 'candy-outline',
  nuts: 'peanut-outline',
};

export const TAG_GROUP_ICONS: Record<TagGroup | 'custom', string> = {
  effort: 'timer-outline',
  occasion: 'calendar-star',
  technique: 'chef-hat',
  character: 'star-outline',
  main_ingredient: 'food-apple-outline',
  custom: 'tag-outline',
};

/** Equipment shows the icon of its group. */
export const APPLIANCE_GROUP_ICONS: Record<ApplianceGroup, string> = {
  heat: 'stove',
  electric: 'blender-outline',
  baking: 'cupcake',
  tools: 'tools',
};

const FALLBACK: Record<TermKind, string> = {
  course: 'silverware-fork-knife',
  cuisine: 'earth',
  tag: 'tag-outline',
  appliance: 'tools',
};

/** Regional indicator symbols: "IT" becomes the Italian flag. */
export function flagEmoji(iso: string): string {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export function termIcon(term: { id: string; kind: TermKind; group?: string | null }): TermIcon {
  const slug = term.id.slice(term.kind.length + 1);
  if (term.kind === 'cuisine') {
    const country = CUISINE_COUNTRIES[slug];
    if (country) return { kind: 'emoji', value: flagEmoji(country) };
  }
  const table =
    term.kind === 'course' ? COURSE_ICONS : term.kind === 'cuisine' ? CUISINE_ICONS : TAG_ICONS;
  const name =
    table[slug] ??
    (term.kind === 'tag' && term.group ? TAG_GROUP_ICONS[term.group as TagGroup] : undefined) ??
    FALLBACK[term.kind];
  return { kind: 'icon', name };
}

/** Every icon name used here, for the test that checks they exist. */
export const ALL_TERM_ICON_NAMES = [
  ...Object.values(COURSE_ICONS),
  ...Object.values(CUISINE_ICONS),
  ...Object.values(TAG_ICONS),
  ...Object.values(TAG_GROUP_ICONS),
  ...Object.values(APPLIANCE_GROUP_ICONS),
  ...Object.values(FALLBACK),
];
