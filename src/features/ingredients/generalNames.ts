// Names so general that people mean the plain kind with them: "Mehl", "flour" and "farina" are
// normal wheat flour (docs/adr/0039). Only on their own or with a harmless word: "Reismehl",
// "farina di ceci" and "gluten-free flour" are other foods with other allergens. Pure.
import { normalizeName } from '@/features/suggestions/match';

const GENERAL: Readonly<Record<string, readonly string[]>> = {
  flour_405: [
    'Mehl',
    'Weizenmehl',
    'Haushaltsmehl',
    'Weißmehl',
    'Flour',
    'All-purpose flour',
    'AP flour',
    'Wheat flour',
    'White flour',
    'Farina',
    'Farina bianca',
    'Farina di frumento',
    'Farina di grano tenero',
    'Farine',
    'Farine de blé',
    'Harina',
    'Harina de trigo',
  ],
  // "Whole" alone only describes ("whole almonds").
  flour_wholewheat: ['Whole wheat flour'],
};

/** Words that say nothing about the kind: joining words, how it is used, how it is prepared. */
const HARMLESS = new Set(
  [
    'di d del della dei delle of the a an und and e ed oder or de du',
    'etwas extra zusatzlich mehr normal normale normales gewohnlich gewohnliches',
    'gesiebt gesiebte gesiebtes gesiebter hell helles zum zur fur die der das den',
    'bestauben ausrollen arbeiten kneten arbeitsflache arbeitsplatte flache form teig',
    'some plus more regular normal sifted for dusting rolling kneading work surface pan dough',
    'setacciata setacciato comune normale per la il lo q b qb quanto basta spolverare',
    'spolverizzare infarinare stendere spianatoia piano lavoro teglia stampo impasto altra poca po',
  ]
    .join(' ')
    .split(' '),
);

/** The words that can name the food, in one form ("Flour, for dusting" -> "flour"). */
const core = (words: readonly string[]) => words.filter((word) => !HARMLESS.has(word)).join(' ');

const BY_NAME = new Map(
  Object.entries(GENERAL).flatMap(([id, names]) =>
    names.map((name): [string, string] => [core(normalizeName(name).split(' ')), id]),
  ),
);

/** The food a general name stands for; `words` are normalized. Null when it says more. */
export function generalFood(words: readonly string[]): string | null {
  return BY_NAME.get(core(words)) ?? null;
}

/** Whether the word belongs to the name of the food and not to how it is used. */
export const namesFood = (word: string): boolean => !HARMLESS.has(word);

export const GENERAL_NAMES: readonly [name: string, id: string][] = Object.entries(GENERAL).flatMap(
  ([id, names]) => names.map((name): [string, string] => [name, id]),
);
const GENERAL_KEYS = new Set(GENERAL_NAMES.map(([name]) => normalizeName(name)));

/** Found by `generalFood` only, never as a part of a longer name. */
export const isGeneralName = (key: string): boolean => GENERAL_KEYS.has(key);
