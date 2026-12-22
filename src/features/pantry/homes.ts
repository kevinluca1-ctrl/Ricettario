// Homes and their storage places (ADR-0019). Pure.
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';

export type PlaceLike = {
  id: string;
  homeId: string;
  kind: StorageLocation;
  name: string | null;
  spot: string | null;
};
export type WhereToPut = { location: StorageLocation; placeId?: string | null };

/**
 * The storage place something goes to: the chosen one; else the first of that kind; else, in a
 * home without one (no spice rack), the pantry or whatever place there is.
 */
export function pickPlace<T extends PlaceLike>(places: readonly T[], where: WhereToPut): T | null {
  return (
    places.find((place) => place.id === where.placeId) ??
    places.find((place) => place.kind === where.location) ??
    places.find((place) => place.kind === 'pantry') ??
    places[0] ??
    null
  );
}

/** Same spot together, what has no spot first; within a spot in the usual order of the kinds. */
export function sortPlaces<T extends PlaceLike & { sortOrder: number }>(places: readonly T[]): T[] {
  const kind = (place: T) => STORAGE_LOCATIONS.indexOf(place.kind);
  return [...places].sort(
    (a, b) =>
      (a.spot ?? '').localeCompare(b.spot ?? '') ||
      kind(a) - kind(b) ||
      a.sortOrder - b.sortOrder ||
      (a.name ?? '').localeCompare(b.name ?? ''),
  );
}

/** A short key for a row or chip: the kind for the first place of a kind, else the id. */
export const placeKey = (places: readonly PlaceLike[], place: PlaceLike): string =>
  places.find((other) => other.kind === place.kind)?.id === place.id ? place.kind : place.id;
