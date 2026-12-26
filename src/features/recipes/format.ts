import type { Language } from '@/i18n/languages';

import { countedName, countedPreparation } from './counted';

export type ParsedNumber = { ok: true; value: number | null } | { ok: false };

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅕': 0.2,
  '⅛': 0.125,
};

/**
 * Parses what people type as an amount: "200", "1,5", "1.5", "1/2", "1 1/2", "½", "1½".
 * Empty input is a valid "no amount" (null).
 */
export function parseQuantity(text: string): ParsedNumber {
  let input = text.trim();
  if (input === '') return { ok: true, value: null };

  let total = 0;
  const lastChar = input.slice(-1);
  const unicode = UNICODE_FRACTIONS[lastChar];
  if (unicode !== undefined) {
    total += unicode;
    input = input.slice(0, -1).trim();
    if (input === '') return { ok: true, value: total };
  }

  const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(input);
  if (mixed) {
    const [, whole, num, den] = mixed;
    if (Number(den) === 0) return { ok: false };
    return { ok: true, value: total + Number(whole) + Number(num) / Number(den) };
  }
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(input);
  if (fraction) {
    const [, num, den] = fraction;
    if (Number(den) === 0) return { ok: false };
    return { ok: true, value: total + Number(num) / Number(den) };
  }
  return parseDecimal(input, total);
}

/** "1,5" and "1.5" both mean one and a half. Thousands separators are not supported. */
export function parseOptionalNumber(text: string): ParsedNumber {
  const input = text.trim();
  if (input === '') return { ok: true, value: null };
  return parseDecimal(input, 0);
}

function parseDecimal(input: string, add: number): ParsedNumber {
  if (!/^-?\d+([.,]\d+)?$|^-?[.,]\d+$/.test(input)) return { ok: false };
  const value = Number(input.replace(',', '.'));
  return Number.isFinite(value) ? { ok: true, value: value + add } : { ok: false };
}

/** What may stand in an amount: digits, a decimal sign, a fraction. No letters. */
export function quantityChars(text: string): string {
  return text.replace(/⁄/g, '/').replace(/[^\d.,/\s¼½¾⅓⅔⅕⅛]/gu, '');
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Locale-aware number with at most 2 decimals (decimal comma in DE and IT). */
export function formatNumber(value: number, language: Language): string {
  let formatter = formatters.get(language);
  if (!formatter) {
    formatter = new Intl.NumberFormat(language, { maximumFractionDigits: 2, useGrouping: false });
    formatters.set(language, formatter);
  }
  return formatter.format(value);
}

/** Number for an input field, or '' for null. Round-trips through `parseQuantity`. */
export function numberToInput(value: number | null, language: Language): string {
  return value === null ? '' : formatNumber(value, language);
}

export function splitMinutes(total: number): { hours: number; minutes: number } {
  const rounded = Math.max(0, Math.round(total));
  return { hours: Math.floor(rounded / 60), minutes: rounded % 60 };
}

export type IngredientLineParts = {
  /** "200 g", "2", or null when there is no amount. */
  amount: string | null;
  name: string;
  /** Preparation, "to taste" and "optional" notes. */
  notes: string[];
};

type Fraction = readonly [number, string];
const QUARTERS: readonly Fraction[] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];
const THIRDS: readonly Fraction[] = [
  [1 / 3, '⅓'],
  [2 / 3, '⅔'],
];
/** The fractions offered for a tap next to an amount. */
export const FRACTION_CHIPS = QUARTERS.map(([, sign]) => sign);

/** Units usually written with fractions, where scaling also gives thirds: spoons, cups, ounces. */
const FRACTION_UNITS = new Set(['tsp', 'tbsp', 'cup', 'oz', 'lb', 'fl_oz']);

/**
 * An amount as the app always writes it: halves and quarters as ½, ¼ and ¾, with every unit
 * ("½ kg", "1½ eggs"). Thirds only for spoons, cups and pieces: a bottle holds 0.33 l.
 */
export function formatAmount(value: number, unit: string | null, language: Language): string {
  const rounded = unit !== null && FRACTION_UNITS.has(unit);
  const pieces = unit === null || unit === 'pc';
  const whole = Math.floor(value + 1e-9);
  const rest = value - whole;
  if (rounded && rest < 0.01) return String(whole);
  const known = rounded || pieces ? [...QUARTERS, ...THIRDS] : QUARTERS;
  const fraction = known.find(([part]) => Math.abs(part - rest) < (rounded ? 0.02 : 0.004));
  if (fraction) return whole > 0 ? `${whole}${fraction[1]}` : fraction[1];
  return formatNumber(value, language);
}

/** An amount for its input field, or '' for null. Round-trips through `parseQuantity`. */
export function quantityToInput(
  value: number | null,
  unit: string | null,
  language: Language,
): string {
  return value === null ? '' : formatAmount(value, unit, language);
}

const ENDS_IN_FRACTION = /[¼½¾⅓⅔]$/;

/** "1/2", "0.5" and "0,5" become "½" once the field is left; other text stays as typed. */
export function tidyQuantity(text: string, unit: string | null, language: Language): string {
  const parsed = parseQuantity(text);
  if (!parsed.ok || parsed.value === null) return text;
  const shown = formatAmount(parsed.value, unit, language);
  return ENDS_IN_FRACTION.test(shown) ? shown : text;
}

/** A tap on ½ next to "1" gives "1½"; the same tap again takes it away. */
export function withFraction(text: string, sign: string): string {
  const parsed = parseQuantity(text);
  const whole = parsed.ok && parsed.value !== null ? Math.floor(parsed.value + 1e-9) : 0;
  const head = whole > 0 ? String(whole) : '';
  return text.trim().endsWith(sign) ? head : `${head}${sign}`;
}

/**
 * Builds the parts of an ingredient line. Units come translated from the caller;
 * the "piece" unit is not shown ("2 eggs", not "2 pcs eggs").
 */
export function ingredientLineParts(
  row: {
    rawText: string;
    quantity: number | null;
    unit: string | null;
    preparation: string | null;
    optional: boolean;
    alternatives?: readonly { rawText: string }[];
    /** Same amount in another unit, shown in brackets: "1 tbsp (15 ml)". */
    equivalent?: { quantity: number; unit: string };
  },
  options: {
    language: Language;
    /** Language the ingredients are written in, when it is not the one of the numbers. */
    written?: Language;
    unitLabel: (unit: string, count: number) => string;
    optionalLabel: string;
    /** "or long grain rice"; omitted when there are no alternatives. */
    alternativesLabel?: (list: string) => string;
  },
): IngredientLineParts {
  const notes: string[] = [];
  const written = options.written ?? options.language;
  if (row.preparation) {
    notes.push(countedPreparation(row.preparation, row.rawText, row.quantity, row.unit, written));
  }
  const show = (quantity: number, unit: string | null) =>
    formatAmount(quantity, unit, options.language);

  let amount: string | null = null;
  if (row.unit === 'to_taste') {
    notes.push(options.unitLabel('to_taste', 1));
    if (row.quantity !== null) amount = show(row.quantity, null);
  } else if (row.quantity !== null) {
    const number = show(row.quantity, row.unit);
    amount =
      row.unit && row.unit !== 'pc'
        ? `${number} ${options.unitLabel(row.unit, row.quantity)}`
        : number;
  } else if (row.unit && row.unit !== 'pc') {
    amount = options.unitLabel(row.unit, 1);
  }
  if (amount && row.equivalent) {
    const { quantity, unit } = row.equivalent;
    amount = `${amount} (${show(quantity, unit)} ${options.unitLabel(unit, quantity)})`;
  }

  if (row.optional) notes.push(options.optionalLabel);
  if (row.alternatives && row.alternatives.length > 0 && options.alternativesLabel) {
    notes.push(options.alternativesLabel(row.alternatives.map((alt) => alt.rawText).join(', ')));
  }
  return { amount, name: countedName(row.rawText, row.quantity, row.unit, written), notes };
}
