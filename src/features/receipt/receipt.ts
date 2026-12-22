// A read receipt turned into rows the user checks before anything is saved. Pure: the AI copied
// the print; this file only sorts, converts and checks it. Prices are never changed here, only
// compared with the printed total so a misread line shows up before it is saved.
import type { Receipt, ReceiptKind } from '@/features/import/ai/receipt';
import type { Place } from '@/features/pantry/aisles';

/** What the user decides per row: food, a household item, or leave it out. */
export type RowKind = 'food' | 'household' | 'ignore';

/** The setting for household items: ask on first sight, always track, or never. */
export type HouseholdMode = 'ask' | 'on' | 'off';

export type ReceiptRow = {
  key: string;
  /** The line as printed. */
  text: string;
  name: string;
  /** What the AI called it; "ignore" rows can be brought in again. */
  sourceKind: ReceiptKind;
  kind: RowKind;
  include: boolean;
  ingredientId: string | null;
  /** The user chose the food by hand: the printed name is remembered for next time. */
  taught: boolean;
  /** Where it goes at home. */
  location: Place;
  /** The storage place the user chose; without it the first of that kind. */
  placeId?: string | null;
  count: number;
  packQuantity: number | null;
  unit: string | null;
  /** The line's total in cents as printed; null when unreadable. */
  lineCents: number | null;
};

const toCents = (euro: number | null): number | null =>
  euro === null ? null : Math.round(euro * 100);

/**
 * One row per printed line. Food comes in by default; household items come in only when the
 * user tracks them; lasting goods (a drill), deposits and discounts stay out until the user
 * brings them in.
 */
export function buildRows(
  receipt: Receipt,
  guessFood: (name: string) => string | null,
  household: HouseholdMode,
  placeOf: (ingredientId: string | null, name: string) => Place = () => 'pantry',
): ReceiptRow[] {
  return receipt.lines.map((line, index) => {
    const kind: RowKind =
      line.kind === 'food' ? 'food' : line.kind === 'household' ? 'household' : 'ignore';
    const ingredientId = kind === 'food' ? guessFood(line.name) : null;
    const discount = line.lineTotal !== null && line.lineTotal < 0;
    return {
      key: `line-${index}`,
      text: line.text,
      name: line.name,
      sourceKind: line.kind,
      kind: discount ? 'ignore' : kind,
      include: !discount && (kind === 'food' || (kind === 'household' && household === 'on')),
      ingredientId,
      taught: false,
      location: kind === 'food' ? placeOf(ingredientId, line.name) : 'pantry',
      count: line.count,
      packQuantity: line.packQuantity,
      unit: line.unit,
      lineCents: toCents(line.lineTotal),
    };
  });
}

/** True when the receipt has household items and the user has not decided yet. */
export function needsHouseholdQuestion(rows: readonly ReceiptRow[], mode: HouseholdMode): boolean {
  return mode === 'ask' && rows.some((row) => row.sourceKind === 'household');
}

/** What arrives at home: packs times content, or the number of pieces when no content is printed. */
export function amountOf(row: Pick<ReceiptRow, 'count' | 'packQuantity' | 'unit'>): {
  quantity: number;
  unit: string;
} {
  if (row.packQuantity !== null && row.unit !== null) {
    return { quantity: Math.round(row.count * row.packQuantity * 1000) / 1000, unit: row.unit };
  }
  return { quantity: row.count, unit: 'pc' };
}

/** The price of one pack: the line total over the number bought. */
export function packPriceCents(row: Pick<ReceiptRow, 'count' | 'lineCents'>): number | null {
  return row.lineCents === null || row.count <= 0 ? null : Math.round(row.lineCents / row.count);
}

export type TotalCheck = {
  /** Sum of every printed line (discounts and deposits included). */
  sumCents: number;
  totalCents: number;
  /** Lines with no readable price. */
  unreadable: number;
  matches: boolean;
};

/**
 * Do the lines add up to the printed total? Counts every line, also the ones left out, with the
 * prices as corrected by the user. Two cents of slack for rounding. Null without a total.
 */
export function checkTotal(
  rows: readonly Pick<ReceiptRow, 'lineCents'>[],
  printedTotal: number | null,
): TotalCheck | null {
  const total = toCents(printedTotal);
  if (total === null) return null;
  const sum = rows.reduce((acc, row) => acc + (row.lineCents ?? 0), 0);
  const unreadable = rows.filter((row) => row.lineCents === null).length;
  return {
    sumCents: sum,
    totalCents: total,
    unreadable,
    matches: unreadable === 0 && Math.abs(sum - total) <= 2,
  };
}

/** The shop on the receipt matched to a known store by name (accents and case ignored). */
export function matchStore<T extends { id: string; name: string }>(
  printed: string | null,
  stores: readonly T[],
  fold: (text: string) => string,
): T | null {
  if (!printed) return null;
  const text = fold(printed);
  const hits = stores.filter((store) => {
    const name = fold(store.name);
    return name.length >= 2 && new RegExp(`(^|[^a-z0-9])${escape(name)}($|[^a-z0-9])`).test(text);
  });
  return hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
