// Foods seen in a photo of the fridge, turned into rows the user checks (Phase 5). Pure.
import type { Confidence, SeenInventory } from '@/features/import/ai/inventory';
import type { Place } from '@/features/pantry/aisles';
import { convertAmount } from '@/features/pantry/stock';
import { fold } from '@/features/search/text';

export type NewPlace = { kind: Place; spot: string | null };
export const newPlaceKey = (place: NewPlace): string => `${place.kind}:${fold(place.spot ?? '')}`;

export type ShelfRow = {
  key: string;
  name: string;
  ingredientId: string | null;
  /** The user chose the food by hand: remembered for next time. */
  taught: boolean;
  quantity: number | null;
  unit: string | null;
  location: Place;
  /** The storage place; without it the first of that kind in the home. */
  placeId?: string | null;
  confidence: Confidence;
  include: boolean;
  /** The stock item this food already has at home; ticking the row corrects its amount. */
  existingId: string | null;
  /** Only a dictated list has dates and may name a storage place the home does not have yet. */
  expiresOn?: string | null;
  newPlace?: NewPlace | null;
  /** Not food: goes to the household part of the stock. */
  household?: boolean;
};

export type KnownStock = {
  id: string;
  ingredientId: string | null;
  name: string;
  location: string;
  placeId?: string | null;
};

const RANK: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

/** The same food at home: in the same place first, else anywhere. */
export function findExisting(
  food: { ingredientId: string | null; name: string; location: string; placeId?: string | null },
  stock: readonly KnownStock[],
): string | null {
  const same = stock.filter((item) =>
    food.ingredientId !== null
      ? item.ingredientId === food.ingredientId
      : item.ingredientId === null && fold(item.name) === fold(food.name),
  );
  return (
    (
      same.find((item) => food.placeId && item.placeId === food.placeId) ??
      same.find((item) => item.location === food.location) ??
      same[0]
    )?.id ?? null
  );
}

/**
 * One row per food, surest first. The same food seen twice becomes one row (amounts add up when
 * they convert). Guesses and food that is already noted at home start unticked: a photo must
 * never count the same milk twice.
 */
export function buildShelfRows(
  seen: SeenInventory,
  resolve: (name: string) => string | null,
  location: Place,
  stock: readonly KnownStock[],
  placeId: string | null = null,
): ShelfRow[] {
  const rows: ShelfRow[] = [];
  seen.items.forEach((item, index) => {
    const ingredientId = resolve(item.name);
    const quantity = item.quantity;
    const unit = quantity === null ? null : (item.unit ?? 'pc');
    const twin = rows.find((row) =>
      ingredientId !== null
        ? row.ingredientId === ingredientId
        : row.ingredientId === null && fold(row.name) === fold(item.name),
    );
    if (twin) {
      const more = quantity === null ? null : convertAmount(quantity, unit, twin.unit);
      if (twin.quantity === null) {
        twin.quantity = quantity;
        twin.unit = unit;
      } else if (more !== null) {
        twin.quantity += more;
      }
      if (RANK[item.confidence] < RANK[twin.confidence]) twin.confidence = item.confidence;
      twin.include = twin.existingId === null && twin.confidence !== 'low';
      return;
    }
    const existingId = findExisting({ ingredientId, name: item.name, location, placeId }, stock);
    rows.push({
      key: `seen-${index}`,
      name: item.name,
      ingredientId,
      taught: false,
      quantity,
      unit,
      location,
      ...(placeId ? { placeId } : {}),
      confidence: item.confidence,
      include: existingId === null && item.confidence !== 'low',
      existingId,
    });
  });
  return rows.sort((a, b) => RANK[a.confidence] - RANK[b.confidence]);
}
