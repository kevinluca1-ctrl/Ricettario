// What was read out in front of the pantry, as rows the user checks (ADR-0020). Pure.
import type { DictatedStock, SpokenItem } from '@/features/import/ai/dictateStock';
import type { PlaceLike } from '@/features/pantry/homes';
import type { NewPlace, ShelfRow } from '@/features/shelf/shelf';
import { fold } from '@/features/search/text';
import type { StorageLocation } from '@/db/schema/types';

import { amountWasSaid, nameWasSaid, wasSaid } from './said';
import { dateFitsQuote, resolveSpokenDate } from './spokenDate';

export type DictatedRow = ShelfRow & {
  expiresOn: string | null;
  newPlace: NewPlace | null;
  /** No storage place was named: the usual one is filled in and marked. */
  placeMissing: boolean;
  household: boolean;
  /** The words it came from. */
  heard: string | null;
};

type Stock = {
  id: string;
  kind: string;
  ingredientId: string | null;
  name: string;
  placeId: string | null;
  expiresOn: string | null;
};

/** Packs times size, only from numbers that were spoken. */
function amountOf(item: SpokenItem): { quantity: number | null; unit: string | null } {
  const heard = item.heard ?? '';
  const count = item.count !== null && amountWasSaid(item.count, heard) ? item.count : null;
  const size = item.quantity !== null && amountWasSaid(item.quantity, heard) ? item.quantity : null;
  if (item.quantity !== null && size === null && item.count === null) {
    return { quantity: null, unit: null };
  }
  if (size !== null) {
    const same = count === size && item.unit === 'pc';
    return {
      quantity: count === null || same ? size : Math.round(count * size * 1000) / 1000,
      unit: item.unit ?? 'pc',
    };
  }
  // "Two packs of rice" with a size nobody said: the packs count, the size does not.
  const packs = item.quantity === null && item.unit !== null ? item.unit : 'pc';
  return count === null ? { quantity: null, unit: null } : { quantity: count, unit: packs };
}

/** The place a kind and a spot mean, when the home already has it. */
function knownPlace(
  wanted: { kind: StorageLocation; spot: string | null },
  places: readonly PlaceLike[],
): PlaceLike | undefined {
  const spot = fold(wanted.spot ?? '');
  return places.find((place) => place.kind === wanted.kind && fold(place.spot ?? '') === spot);
}

/**
 * The stock item a spoken line means: the same thing in the same place, and not another date.
 * Reading a shelf out again then corrects what is noted there instead of listing it twice.
 */
export function notedAs(
  line: Pick<DictatedRow, 'name' | 'ingredientId' | 'expiresOn' | 'household'> & {
    placeId?: string | null;
  },
  stock: readonly Stock[],
): string | null {
  if (!line.placeId) return null;
  return (
    stock.find(
      (row) =>
        row.placeId === line.placeId &&
        (row.kind === 'household') === line.household &&
        (row.expiresOn === null || line.expiresOn === null || row.expiresOn === line.expiresOn) &&
        (line.ingredientId !== null
          ? row.ingredientId === line.ingredientId
          : row.ingredientId === null && fold(row.name) === fold(line.name)),
    )?.id ?? null
  );
}

export function dictatedRows(
  answer: DictatedStock,
  options: {
    transcript: string;
    places: readonly PlaceLike[];
    /** Short keys the model was given for the places. */
    keyOf: (place: PlaceLike) => string;
    resolve: (name: string) => string | null;
    usualPlace: (ingredientId: string | null, name: string) => StorageLocation;
    stock: readonly Stock[];
    today: Date;
    /** Household items are kept in the stock (setting). */
    householdOn: boolean;
  },
): DictatedRow[] {
  const { transcript, places, keyOf, resolve, stock, today, householdOn } = options;
  const taken = new Set<string>();
  // A place counts until another one is named.
  let place: PlaceLike | null = null;
  let newPlace: DictatedRow['newPlace'] = null;
  return answer.items.map((item, index) => {
    const listed = places.find((candidate) => keyOf(candidate) === item.place);
    const named = item.newPlace ? knownPlace(item.newPlace, places) : undefined;
    if (listed || named) {
      place = listed ?? named ?? null;
      newPlace = null;
    } else if (item.newPlace) {
      place = null;
      newPlace = item.newPlace;
    }
    const ingredientId = item.household ? null : resolve(item.name);
    const placeMissing = place === null && newPlace === null;
    const here = place as PlaceLike | null;
    const location = here?.kind ?? newPlace?.kind ?? options.usualPlace(ingredientId, item.name);
    const said = wasSaid(item.heard, transcript) || nameWasSaid(item.name, transcript);
    const { quantity, unit } = wasSaid(item.heard, transcript)
      ? amountOf(item)
      : { quantity: null, unit: null };
    const expiresOn =
      item.date &&
      wasSaid(item.heardDate, transcript) &&
      dateFitsQuote(item.date, item.heardDate ?? '')
        ? resolveSpokenDate(item.date, today)
        : null;
    const existing = notedAs(
      {
        name: item.name,
        ingredientId,
        placeId: here?.id ?? null,
        expiresOn,
        household: item.household,
      },
      stock.filter((row) => !taken.has(row.id)),
    );
    if (existing) taken.add(existing);
    return {
      key: `said-${index}`,
      name: item.name,
      ingredientId,
      taught: false,
      quantity,
      unit,
      location,
      placeId: here?.id ?? null,
      newPlace,
      placeMissing,
      expiresOn,
      heard: item.heard,
      confidence: said ? 'high' : 'low',
      household: item.household,
      include: said && (!item.household || householdOn),
      existingId: existing,
    };
  });
}
