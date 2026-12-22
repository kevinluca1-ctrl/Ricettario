// Where something bought usually goes when its food is not in the library: a few trilingual
// words are enough to keep ham and cheese out of the cupboard. Only a starting value; the user
// changes the place with one tap. Pure.
import type { Place } from '@/features/pantry/aisles';
import { normalizeName } from '@/features/suggestions/match';

/** Checked in this order: "Tiefkühl" beats what is frozen, "canned" beats what is in the can. */
const WORDS: readonly (readonly [Place, string])[] = [
  ['freezer', 'tk tiefkuhl tiefgekuhlt frozen gefroren surgelato surgelati surgelata eis gelato'],
  ['pantry', 'dose dosen canned konserve scatola getrocknet dried secco chips crisps keks kekse'],
  [
    'fridge',
    'schinken ham prosciutto wurst salami sausage salame mortadella aufschnitt speck bacon fleisch ' +
      'meat carne hack steak filet filetto chicken hahnchen pollo pute turkey tacchino rind beef ' +
      'manzo schwein pork maiale fisch fish pesce lachs salmon salmone kase cheese formaggio quark ' +
      'curd topfen joghurt yogurt yoghurt milch milk latte sahne cream panna butter burro ei eier ' +
      'egg eggs uova uovo salat salad lettuce insalata tomaten tomaten tomato tomatoes pomodori ' +
      'pomodorini gurke cucumber cetriolo spinat spinach spinaci pilze mushrooms funghi beeren ' +
      'berries hummus tofu frische fresh fresco fresca feta mozzarella skyr kefir pesto',
  ],
  ['spices', 'gewurz spice spices spezie pfeffer pepper pepe zimt cinnamon cannella oregano curry'],
];

const LISTS = WORDS.map(([place, text]) => [place, text.split(' ')] as const);

export function guessPlace(name: string): Place | null {
  const words = normalizeName(name).split(' ');
  for (const [place, list] of LISTS) {
    const hit = words.some((word) =>
      // Whole words, or the end of a German compound ("Kochschinken", "Bergkäse").
      list.some((known) => word === known || (known.length >= 4 && word.endsWith(known))),
    );
    if (hit) return place;
  }
  return null;
}
