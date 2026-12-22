// Recipe needs against what is at home (Phase 5 and 6). Pure functions: no AI, no database.
// Amounts are compared in the unit the recipe uses; mass, volume and pieces convert through
// the ingredient's density and average piece weight when those are known.
import { convert, dimensionOf, toGrams } from '@/features/scaling/units';

import { childrenOf, INGREDIENT_PARENTS } from '@/db/seed/parents';
import { fold } from '@/features/search/text';

export type IngredientFacts = { densityGPerMl?: number | null; avgUnitWeightG?: number | null };

/** One line a recipe (or a shopping list) needs. `quantity` null means "to taste". */
export type NeedLine = {
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  optional?: boolean;
  /** Recipe ids this line comes from, kept when lines are merged. */
  sources?: readonly string[];
  /** "Or ..." foods the recipe allows instead. */
  alternatives?: readonly { ingredientId: string | null; name: string }[];
};

/** One item at home. `quantity` null means "some, amount not noted". */
export type StockItem = {
  id: string;
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  /** ISO date (yyyy-mm-dd), used to use the oldest first. */
  expiresOn: string | null;
};

export type Need = Omit<NeedLine, 'optional' | 'sources' | 'alternatives'> & {
  key: string;
  optional: boolean;
  sources: readonly string[];
  alternatives: readonly { ingredientId: string | null; name: string }[];
};

/** Converts an amount between units, also between pieces and weight when the weight is known. */
export function convertAmount(
  quantity: number,
  from: string | null,
  to: string | null,
  facts: IngredientFacts = {},
): number | null {
  if (from === to) return quantity;
  if (from === null || to === null) return null;
  const direct = convert(quantity, from, to, facts.densityGPerMl);
  if (direct !== null) return direct;
  if (from === 'pc' && dimensionOf(to) !== 'count') {
    const grams = toGrams(quantity, 'pc', facts);
    return grams === null ? null : convert(grams, 'g', to, facts.densityGPerMl);
  }
  if (to === 'pc' && facts.avgUnitWeightG) {
    const grams = toGrams(quantity, from, facts);
    return grams === null ? null : grams / facts.avgUnitWeightG;
  }
  return null;
}

const keyOf = (line: NeedLine) => line.ingredientId ?? `text:${fold(line.name)}`;

/**
 * Adds up lines of the same food, also across recipes. Amounts that convert are summed in
 * the unit of the first line; amounts that do not (a pinch and a spoon, pieces of an
 * ingredient without a piece weight) stay separate lines. A line needed by any recipe is
 * not optional.
 */
export function mergeNeeds(
  lines: readonly NeedLine[],
  factsOf: (id: string) => IngredientFacts = () => ({}),
): Need[] {
  const merged: Need[] = [];
  for (const line of lines) {
    const key = keyOf(line);
    const facts = line.ingredientId ? factsOf(line.ingredientId) : {};
    const sources = line.sources ?? [];
    const target = merged.find((need) => {
      if (need.key !== key) return false;
      if (need.quantity === null || line.quantity === null) {
        return need.quantity === null && line.quantity === null && need.unit === line.unit;
      }
      return convertAmount(line.quantity, line.unit, need.unit, facts) !== null;
    });
    if (!target) {
      merged.push({
        key,
        ingredientId: line.ingredientId,
        name: line.name,
        quantity: line.quantity,
        unit: line.unit,
        optional: line.optional ?? false,
        sources: [...new Set(sources)],
        alternatives: line.alternatives ?? [],
      });
      continue;
    }
    if (line.quantity !== null && target.quantity !== null) {
      target.quantity += convertAmount(line.quantity, line.unit, target.unit, facts) ?? 0;
    }
    target.optional = target.optional && (line.optional ?? false);
    target.sources = [...new Set([...target.sources, ...sources])];
  }
  return merged;
}

export type NeedStatus =
  /** Everything needed is at home. */
  | 'have'
  /** Some is at home; `missing` is the rest. */
  | 'partial'
  /** None at home. */
  | 'missing'
  /** Something of this food is at home but its unit cannot be compared. */
  | 'check'
  /** The line has no library ingredient, so it cannot be looked up. */
  | 'unmatched';

export type NeedCheck = {
  need: Need;
  status: NeedStatus;
  /** What is at home, in the need's unit (null when not comparable). */
  have: number | null;
  /** What is still to buy, in the need's unit; null when not a number. */
  missing: number | null;
  /** When something is missing: an allowed alternative that is at home. */
  instead?: { ingredientId: string; name: string };
};

const EPSILON = 1e-6;

/** Items that count for a food: the food itself first, then its kinds (red onion for onion). */
function itemsFor(ingredientId: string, stock: readonly StockItem[]): StockItem[] {
  const kinds = childrenOf(ingredientId);
  const own = stock.filter((item) => item.ingredientId === ingredientId);
  if (kinds.length === 0) return own;
  return [
    ...own,
    ...stock.filter((item) => item.ingredientId !== null && kinds.includes(item.ingredientId)),
  ];
}

/** Compares merged needs with the stock. */
export function checkNeeds(
  needs: readonly Need[],
  stock: readonly StockItem[],
  factsOf: (id: string) => IngredientFacts = () => ({}),
): NeedCheck[] {
  // Several needs share the same stock once, in order: what one line takes is gone for the next.
  const left = new Map(stock.map((item) => [item.id, item.quantity]));
  const atHome = new Set(stock.map((item) => item.ingredientId).filter(Boolean));
  const withInstead = (check: NeedCheck): NeedCheck => {
    if (check.status !== 'missing' && check.status !== 'partial') return check;
    const alt = check.need.alternatives.find(
      (option) => option.ingredientId && atHome.has(option.ingredientId),
    );
    if (alt?.ingredientId) {
      return { ...check, instead: { ingredientId: alt.ingredientId, name: alt.name } };
    }
    // The recipe wants red onion and there is a plain one.
    const general = check.need.ingredientId && INGREDIENT_PARENTS.get(check.need.ingredientId);
    const plain = general ? stock.find((item) => item.ingredientId === general) : undefined;
    return general && plain
      ? { ...check, instead: { ingredientId: general, name: plain.name } }
      : check;
  };
  return needs.map((need) => withInstead(checkOne(need)));
  function checkOne(need: Need): NeedCheck {
    if (!need.ingredientId) return { need, status: 'unmatched', have: null, missing: null };
    const items = itemsFor(need.ingredientId, stock);
    if (items.length === 0) {
      return { need, status: 'missing', have: 0, missing: need.quantity };
    }
    if (need.quantity === null) return { need, status: 'have', have: null, missing: null };
    // A listed item without an amount counts as enough: the user said they have it.
    const anyUnmeasured = items.some((item) => item.quantity === null);
    let available = 0;
    let comparable = false;
    for (const item of items) {
      const quantity = left.get(item.id) ?? null;
      if (quantity === null) continue;
      const facts = factsOf(item.ingredientId ?? need.ingredientId);
      const inNeedUnit = convertAmount(quantity, item.unit, need.unit, facts);
      if (inNeedUnit === null) continue;
      comparable = true;
      const take = Math.min(inNeedUnit, Math.max(0, need.quantity - available));
      available += inNeedUnit;
      if (take > 0) left.set(item.id, quantity * (1 - take / inNeedUnit));
    }
    if (!comparable) {
      return anyUnmeasured
        ? { need, status: 'have', have: null, missing: null }
        : { need, status: 'check', have: null, missing: null };
    }
    if (available + EPSILON >= need.quantity || anyUnmeasured) {
      return { need, status: 'have', have: available, missing: 0 };
    }
    return {
      need,
      status: available <= EPSILON ? 'missing' : 'partial',
      have: available,
      missing: need.quantity - available,
    };
  }
}

/** The lines to buy: everything not fully at home, optional lines left out. */
export function toBuy(checks: readonly NeedCheck[]): NeedLine[] {
  return checks
    .filter(
      (check) => !check.need.optional && ['missing', 'partial', 'unmatched'].includes(check.status),
    )
    .map(({ need, missing, status }) => ({
      ingredientId: need.ingredientId,
      name: need.name,
      quantity: status === 'partial' && missing !== null ? roundAmount(missing) : need.quantity,
      unit: need.unit,
      sources: need.sources,
    }));
}

/** Rounds up to a tidy amount so a list never says 199.99999 g. */
export function roundAmount(value: number): number {
  if (value >= 100) return Math.ceil(value);
  if (value >= 10) return Math.ceil(value * 10) / 10;
  return Math.ceil(value * 100) / 100;
}

export type StockChange = {
  id: string;
  before: number | null;
  /** The new amount; 0 means used up. */
  after: number;
};

/**
 * What "cooked it" takes out of the stock: for each need, the items of that food, the ones
 * that expire first used first. Needs without an amount, and items without an amount, are
 * left alone (nothing to subtract from or by).
 */
export function planDeduction(
  needs: readonly Need[],
  stock: readonly StockItem[],
  factsOf: (id: string) => IngredientFacts = () => ({}),
): StockChange[] {
  const remaining = new Map(stock.map((item) => [item.id, item.quantity]));
  const unitOf = new Map(stock.map((item) => [item.id, item.unit]));
  const changes = new Map<string, StockChange>();
  const order = (a: StockItem, b: StockItem) =>
    (a.expiresOn ?? '9999-12-31').localeCompare(b.expiresOn ?? '9999-12-31');
  for (const need of needs) {
    if (!need.ingredientId || need.quantity === null || need.optional) continue;
    let left = need.quantity;
    const own = need.ingredientId;
    const items = itemsFor(own, stock).sort(
      (a, b) => Number(b.ingredientId === own) - Number(a.ingredientId === own) || order(a, b),
    );
    for (const item of items) {
      if (left <= EPSILON) break;
      const have = remaining.get(item.id);
      if (have === null || have === undefined || have <= 0) continue;
      const facts = factsOf(item.ingredientId ?? own);
      const itemUnit = unitOf.get(item.id) ?? null;
      const haveInNeedUnit = convertAmount(have, itemUnit, need.unit, facts);
      if (haveInNeedUnit === null) continue;
      const take = Math.min(haveInNeedUnit, left);
      const back = convertAmount(take, need.unit, itemUnit, facts);
      if (back === null) continue;
      const after = Math.max(0, have - back);
      remaining.set(item.id, after < EPSILON ? 0 : after);
      left -= take;
      const earlier = changes.get(item.id);
      changes.set(item.id, {
        id: item.id,
        before: earlier ? earlier.before : item.quantity,
        after: after < EPSILON ? 0 : after,
      });
    }
  }
  return [...changes.values()];
}

/** Days from `today` to an ISO date; negative when past. Null for no or a bad date. */
export function daysUntil(expiresOn: string | null, today: Date): number | null {
  if (!expiresOn || !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) return null;
  const [y, m, d] = expiresOn.split('-').map(Number) as [number, number, number];
  const target = Date.UTC(y, m - 1, d);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - start) / 86_400_000);
}

export type Cookability = {
  /** Lines that count (not optional). */
  total: number;
  /** How many of them are not fully at home. */
  missing: number;
};

/** How much of a recipe is at home, for "what can I cook now". Lines of unknown foods count as missing. */
export function cookability(
  lines: readonly NeedLine[],
  stock: readonly StockItem[],
  factsOf: (id: string) => IngredientFacts = () => ({}),
): Cookability {
  const checks = checkNeeds(mergeNeeds(lines, factsOf), stock, factsOf).filter(
    (check) => !check.need.optional,
  );
  return {
    total: checks.length,
    missing: checks.filter((check) => check.status !== 'have' && check.status !== 'check').length,
  };
}

/** The ISO date `days` after `from`, in local time. Used for "keeps about a week". */
export function isoDateIn(days: number, from: Date): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
