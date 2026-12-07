// Reads one free-text ingredient line ("2 EL Olivenöl", "Spaghetti 320 g",
// "400 gr di savoiardi", "1 1/2 cups flour") into amount, unit and name. Pure, no AI.
// German, Italian and English. Anything it cannot place stays in the name and the
// line is kept as written (`rawText`), so nothing is lost.
//
// Only relative imports, so the Supabase Edge Function (Deno) can use this file.
import type { UnitCode } from '../recipes/units';

export type ParsedIngredientLine = {
  rawText: string;
  name: string;
  quantity: number | null;
  /** Upper value when the line gives a range ("2-3 Eier", "2 oder 3"). */
  quantityMax: number | null;
  unit: UnitCode | null;
  /** Unit as written when it is not one of the codes ("Becher", "Msp.", "tazzine"). */
  unitText: string | null;
  preparation: string | null;
  optional: boolean;
};

/** Lower-case spellings, with and without the final dot. Longest match wins. */
const UNIT_WORDS: Readonly<Record<UnitCode, readonly string[]>> = {
  g: ['g', 'gr', 'gramm', 'grammi', 'grammo', 'gram', 'grams', 'gramm.'],
  kg: ['kg', 'kilo', 'kilogramm', 'chilo', 'chilogrammi'],
  oz: ['oz', 'ounce', 'ounces'],
  lb: ['lb', 'lbs', 'pound', 'pounds'],
  ml: ['ml', 'milliliter', 'millilitri', 'millilitre', 'millilitres', 'milliliters'],
  cl: ['cl', 'zentiliter', 'centilitri'],
  dl: ['dl', 'deziliter', 'decilitri'],
  l: ['l', 'liter', 'litre', 'litres', 'liters', 'litro', 'litri', 'lt'],
  fl_oz: ['fl oz', 'fl. oz', 'fluid ounce', 'fluid ounces'],
  cup: ['cup', 'cups'],
  tsp: ['tl', 'teelöffel', 'tsp', 'teaspoon', 'teaspoons', 'cucchiaino', 'cucchiaini'],
  tbsp: [
    'el',
    'esslöffel',
    'tbsp',
    'tbs',
    'tablespoon',
    'tablespoons',
    'cucchiaio',
    'cucchiai',
    'cucchiaio raso',
    'cucchiai rasi',
  ],
  pc: ['stück', 'stk', 'stck', 'pezzo', 'pezzi', 'piece', 'pieces'],
  clove: ['zehe', 'zehen', 'spicchio', 'spicchi', 'clove', 'cloves'],
  slice: ['scheibe', 'scheiben', 'fetta', 'fette', 'slice', 'slices'],
  bunch: ['bund', 'mazzetto', 'mazzo', 'bunch', 'bunches'],
  sprig: ['zweig', 'zweige', 'rametto', 'rametti', 'sprig', 'sprigs'],
  leaf: ['blatt', 'blätter', 'foglia', 'foglie', 'leaf', 'leaves'],
  can: ['dose', 'dosen', 'lattina', 'lattine', 'barattolo', 'can', 'cans', 'tin', 'tins'],
  pack: ['pck', 'päckchen', 'packung', 'pkg', 'bustina', 'bustine', 'pack', 'packet', 'packets'],
  pinch: ['prise', 'prisen', 'pizzico', 'pizzichi', 'pinch', 'pinches'],
  dash: ['spritzer', 'schuss', 'goccio', 'dash', 'splash'],
  to_taste: [],
};

/** Units the app has no code for: kept as written in `unitText`. */
const OTHER_UNIT_WORDS = [
  'msp',
  'messerspitze',
  'becher',
  'tasse',
  'tassen',
  'glas',
  'gläser',
  'handvoll',
  'tazza',
  'tazze',
  'tazzina',
  'tazzine',
  'bicchiere',
  'bicchieri',
  'manciata',
  'noce',
  'handful',
  'stick',
  'sticks',
  'stange',
  'stangen',
  'knolle',
  'knollen',
  'kopf',
  'würfel',
  'cubetto',
  'vasetto',
  'vasetti',
];

/** "nach Geschmack", "q.b.", "to taste": no amount, unit `to_taste`. */
const TO_TASTE =
  /(?:^|[\s,(])(?:q\.\s?b\.?|quanto basta|nach (?:geschmack|belieben)|to taste|as needed|a piacere)(?=$|[\s,).])/i;
const OPTIONAL = /[\s,(]*\b(?:optional|nach wunsch|facoltativ[oaie]|if you like|if desired)\b\)?/i;

const FRACTIONS: Readonly<Record<string, number>> = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅕': 0.2,
  '⅛': 0.125,
};

/** One amount: "1 1/2", "1/2", "1½", "0,5", "1.5", "2", "½". Longest forms first. */
const AMOUNT = String.raw`(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?\s*[½⅓⅔¼¾⅕⅛]|\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅕⅛])`;
/** A range joins two amounts: "2-3", "2 – 3", "2 bis 3", "2 oder 3", "2 o 3", "2 to 3". */
const RANGE_JOIN = String.raw`\s*(?:-|–|—|bis|oder|o|to|or)\s*`;
const LEADING = new RegExp(
  String.raw`^(?:ca\.?|circa|etwa|about|approx\.?)?\s*(${AMOUNT})(?:${RANGE_JOIN}(${AMOUNT}))?`,
  'i',
);
const TRAILING = new RegExp(
  String.raw`\s(${AMOUNT})(?:${RANGE_JOIN}(${AMOUNT}))?(?:\s*([\p{L}.]+(?:\s[\p{L}.]+)?))?$`,
  'iu',
);

export function parseAmount(text: string): number | null {
  const value = text.trim();
  const glyph = /([½⅓⅔¼¾⅕⅛])$/.exec(value);
  if (glyph?.[1]) {
    const head = value.slice(0, -1).trim();
    const whole = head ? Number(head.replace(',', '.')) : 0;
    const part = FRACTIONS[glyph[1]] ?? 0;
    return Number.isFinite(whole) ? whole + part : null;
  }
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(value);
  if (mixed) {
    const denominator = Number(mixed[3]);
    return denominator ? Number(mixed[1]) + Number(mixed[2]) / denominator : null;
  }
  const fraction = /^(\d+)\/(\d+)$/.exec(value);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator ? Number(fraction[1]) / denominator : null;
  }
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
}

type UnitMatch = { unit: UnitCode | null; unitText: string | null; length: number };

const UNIT_LIST: readonly { word: string; unit: UnitCode | null }[] = [
  ...Object.entries(UNIT_WORDS).flatMap(([unit, words]) =>
    words.map((word) => ({ word, unit: unit as UnitCode })),
  ),
  ...OTHER_UNIT_WORDS.map((word) => ({ word, unit: null })),
].sort((a, b) => b.word.length - a.word.length);

/** The unit at the start of `text`, if any: "EL Olivenöl" -> tbsp, length 2. */
function unitAt(text: string): UnitMatch | null {
  const lower = text.toLocaleLowerCase();
  for (const { word, unit } of UNIT_LIST) {
    if (!lower.startsWith(word)) continue;
    let end = word.length;
    if (lower[end] === '.') end += 1;
    const next = lower[end];
    // A unit is a whole word: "g Mehl" yes, "gelbe Paprika" no; "100g" works since it is cut off.
    if (next !== undefined && /[\p{L}\d]/u.test(next)) continue;
    return { unit, unitText: unit ? null : text.slice(0, end).trim(), length: end };
  }
  return null;
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** "Ei(er)" -> "Eier", "Zwiebel(n)" -> "Zwiebeln": Chefkoch's plural markers. */
function plural(name: string): string {
  return name.replace(/(\p{L})\((n|en|er|e|s|nen)\)/gu, '$1$2');
}

/** "Mehl, gesiebt" -> name "Mehl", preparation "gesiebt"; "Äpfel (ca. 700 g)" keeps the note. */
function splitPreparation(text: string): { name: string; preparation: string | null } {
  let name = text;
  const notes: string[] = [];
  const comma = name.indexOf(',');
  if (comma > 0) {
    notes.push(name.slice(comma + 1));
    name = name.slice(0, comma);
  }
  // "(ca. 700 g)" at the end, or "(400 g)" right after the unit: "1 Dose (400 g) Tomaten".
  name = name.replace(
    /^\s*\(([^()]*)\)\s*|\s*\(([^()]*)\)\s*$/gu,
    (_match, head?: string, tail?: string) => {
      notes.unshift(head ?? tail ?? '');
      return ' ';
    },
  );
  const preparation = clean(notes.join(', ')).replace(/^[,;\s]+|[,;\s]+$/g, '');
  return { name: clean(name), preparation: preparation || null };
}

/** Italian and English link words between unit and name: "400 gr di savoiardi", "a pinch of salt". */
function dropLinkWord(text: string): string {
  return text.replace(/^(?:di|d'|of)\s*/i, '');
}

/**
 * Reads an ingredient line. Leading amounts ("200 g Mehl") and trailing ones
 * ("Spaghetti 320 g", GialloZafferano) both work; a line without an amount
 * ("Salz", "Fett für das Blech") keeps everything as the name.
 */
export function parseIngredientLine(line: string): ParsedIngredientLine {
  const rawText = clean(line);
  let rest = rawText;
  let unit: UnitCode | null = null;
  let unitText: string | null = null;
  let quantity: number | null = null;
  let quantityMax: number | null = null;

  const optional = OPTIONAL.test(rest);
  if (optional) rest = clean(rest.replace(OPTIONAL, ' '));
  if (TO_TASTE.test(rest)) {
    unit = 'to_taste';
    rest = clean(rest.replace(TO_TASTE, ' '));
  }

  const leading = LEADING.exec(rest);
  if (leading?.[1]) {
    quantity = parseAmount(leading[1]);
    quantityMax = leading[2] ? parseAmount(leading[2]) : null;
    rest = rest.slice(leading[0].length).trim();
    const found = unitAt(rest);
    if (found) {
      unit = found.unit ?? unit;
      unitText = found.unitText;
      rest = rest.slice(found.length).trim();
    }
  } else {
    const trailing = TRAILING.exec(rest);
    const tail = trailing?.[3];
    const found = tail ? unitAt(tail) : null;
    const before = trailing ? rest.slice(0, trailing.index) : '';
    // "Spaghetti 320 g" or "Tuorli 6"; not "Mehl Type 405" or a line ending in a word that is no unit.
    const isAmount =
      trailing?.[1] !== undefined &&
      !/\b(?:type|typ|tipo|nr\.?|no\.?)$/i.test(before) &&
      (!tail || (found !== null && found.length >= tail.trim().length));
    if (trailing?.[1] && isAmount) {
      quantity = parseAmount(trailing[1]);
      quantityMax = trailing[2] ? parseAmount(trailing[2]) : null;
      if (found) {
        unit = found.unit ?? unit;
        unitText = found.unitText;
      }
      rest = rest.slice(0, trailing.index).trim();
    }
  }

  if (quantity === null) quantityMax = null;
  if (quantityMax !== null && quantity !== null && quantityMax <= quantity) quantityMax = null;
  if (unit === 'to_taste' && quantity !== null) unit = null;

  const { name, preparation } = splitPreparation(plural(dropLinkWord(rest)));
  return {
    rawText,
    name: name || rawText,
    quantity,
    quantityMax,
    unit,
    unitText,
    preparation,
    optional,
  };
}
