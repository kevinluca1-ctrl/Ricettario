// Prices the user entered while shopping, and cost estimates built on them (F48, F49, F19).
// All pure: there is no price source but the user, and no AI. A price is a pack the shop
// presents ("1.29 for 500 g"); the cost of a recipe line is pack arithmetic, the share of
// the pack the recipe uses.
import { convertAmount, type IngredientFacts, type Need } from '@/features/pantry/stock';
import { dimensionOf, toBase } from '@/features/scaling/units';

export type PriceRecord = {
  id: string;
  ingredientId: string;
  /** Euro cents for the whole pack. */
  priceCents: number;
  packQuantity: number;
  packUnit: string;
  storeId: string | null;
  recordedAt: number;
};

/** Euro per base unit: per g, per ml, or per piece (or per bunch, can, ...). */
export type UnitPrice = { eurPerBase: number; baseUnit: string };

/** The base unit of a pack unit: g for weights, ml for volumes, the unit itself for counts. */
export function baseUnitOf(unit: string): string | null {
  const dimension = dimensionOf(unit);
  if (dimension === 'mass') return 'g';
  if (dimension === 'volume') return 'ml';
  return dimension === 'count' ? unit : null;
}

/** 1.29 EUR for 500 g gives 0.00258 EUR per g. Null for an unusable pack. */
export function unitPriceOf(
  record: Pick<PriceRecord, 'priceCents' | 'packQuantity' | 'packUnit'>,
): UnitPrice | null {
  const base = baseUnitOf(record.packUnit);
  if (!base || !(record.packQuantity > 0) || record.priceCents < 0) return null;
  const amount =
    base === record.packUnit
      ? record.packQuantity
      : (toBase(record.packQuantity, record.packUnit) ?? 0);
  return amount > 0 ? { eurPerBase: record.priceCents / 100 / amount, baseUnit: base } : null;
}

export type DisplayUnitPrice = { value: number; per: 'kg' | 'l' | 'pc' | string };

/** The unit price as people read it: per kg, per l, per piece. */
export function displayUnitPrice(price: UnitPrice): DisplayUnitPrice {
  if (price.baseUnit === 'g') return { value: price.eurPerBase * 1000, per: 'kg' };
  if (price.baseUnit === 'ml') return { value: price.eurPerBase * 1000, per: 'l' };
  return { value: price.eurPerBase, per: price.baseUnit };
}

export type PriceMode = 'latest' | 'average' | 'lowest';

export type PriceStats = {
  count: number;
  last: UnitPrice;
  average: UnitPrice;
  lowest: UnitPrice;
  /** Newest minus oldest, as a share of the oldest; null with fewer than two prices. */
  trend: number | null;
};

/**
 * Records with a unit price in the dimension of the newest one, newest first. A price per
 * piece next to prices per kg is left out: the two cannot be compared.
 */
function comparable(records: readonly PriceRecord[]): { record: PriceRecord; price: UnitPrice }[] {
  const priced = [...records]
    .sort((a, b) => b.recordedAt - a.recordedAt)
    .flatMap((record) => {
      const price = unitPriceOf(record);
      return price ? [{ record, price }] : [];
    });
  return priced.filter((entry) => entry.price.baseUnit === priced[0]?.price.baseUnit);
}

/**
 * Last, average and lowest unit price of one ingredient, from its comparable records.
 */
export function priceStats(records: readonly PriceRecord[]): PriceStats | null {
  const same = comparable(records);
  const newest = same[0];
  if (!newest) return null;
  const values = same.map((entry) => entry.price.eurPerBase);
  const oldest = same[same.length - 1];
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    count: same.length,
    last: newest.price,
    average: { eurPerBase: mean, baseUnit: newest.price.baseUnit },
    lowest: { eurPerBase: Math.min(...values), baseUnit: newest.price.baseUnit },
    trend:
      same.length >= 2 && oldest && oldest.price.eurPerBase > 0
        ? (newest.price.eurPerBase - oldest.price.eurPerBase) / oldest.price.eurPerBase
        : null,
  };
}

export type StorePrice = { storeId: string | null; last: UnitPrice; count: number };

/** The newest comparable price in each shop, cheapest first. */
export function pricesByStore(records: readonly PriceRecord[]): StorePrice[] {
  const byStore = new Map<string | null, StorePrice>();
  for (const { record, price } of comparable(records)) {
    const known = byStore.get(record.storeId);
    if (known) known.count += 1;
    else byStore.set(record.storeId, { storeId: record.storeId, last: price, count: 1 });
  }
  return [...byStore.values()].sort((a, b) => a.last.eurPerBase - b.last.eurPerBase);
}

export type TrendPoint = { id: string; recordedAt: number; price: UnitPrice };

/** The last `max` comparable prices, oldest first, for the small chart. */
export function priceTrend(records: readonly PriceRecord[], max = 12): TrendPoint[] {
  return comparable(records)
    .slice(0, max)
    .map(({ record, price }) => ({ id: record.id, recordedAt: record.recordedAt, price }))
    .reverse();
}

export type CostLine = {
  need: Need;
  /** Euro; null when there is no price or the amount cannot be compared with the pack. */
  cost: number | null;
  reason: 'noPrice' | 'noAmount' | 'unitMismatch' | null;
};

export type CostEstimate = {
  lines: CostLine[];
  /** Sum of the lines that have a cost (euro). */
  total: number;
  perPortion: number | null;
  /** Lines that could not be priced. */
  missing: CostLine[];
  /** True when every counted line has a price. */
  complete: boolean;
};

/**
 * What a recipe costs from the user's own prices: for each line, the share of the pack it
 * uses. Optional lines and lines without an amount are not priced; a line with a price in
 * a unit that cannot be compared with the amount (a pack in pieces, an amount in spoons
 * with no density) is reported, not guessed.
 */
export function estimateCost(
  needs: readonly Need[],
  statsOf: (ingredientId: string) => PriceStats | null,
  factsOf: (ingredientId: string) => IngredientFacts,
  servings: number,
  mode: PriceMode = 'latest',
): CostEstimate {
  const lines: CostLine[] = [];
  for (const need of needs) {
    if (need.optional) continue;
    if (!need.ingredientId) {
      lines.push({ need, cost: null, reason: 'noPrice' });
      continue;
    }
    if (need.quantity === null) {
      lines.push({ need, cost: null, reason: 'noAmount' });
      continue;
    }
    const stats = statsOf(need.ingredientId);
    if (!stats) {
      lines.push({ need, cost: null, reason: 'noPrice' });
      continue;
    }
    const price =
      mode === 'average' ? stats.average : mode === 'lowest' ? stats.lowest : stats.last;
    const amount = convertAmount(
      need.quantity,
      need.unit,
      price.baseUnit,
      factsOf(need.ingredientId),
    );
    if (amount === null) {
      lines.push({ need, cost: null, reason: 'unitMismatch' });
      continue;
    }
    lines.push({ need, cost: amount * price.eurPerBase, reason: null });
  }
  const total = lines.reduce((sum, line) => sum + (line.cost ?? 0), 0);
  const missing = lines.filter((line) => line.cost === null && line.reason !== 'noAmount');
  return {
    lines,
    total,
    perPortion: servings > 0 ? total / servings : null,
    missing,
    complete: missing.length === 0,
  };
}

/** "2,58 €" in German and Italian, "€2.58" in English. */
export function formatMoney(value: number, language: string): string {
  return new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' }).format(value);
}
