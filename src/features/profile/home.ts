// What the profile changes in Discover: dishes from where the user comes from, and favourite
// cuisines first among equals. Pure.
import type { PlaceRow } from '@/db/repositories/atlas';
import type { Profile } from '@/db/repositories/profile';
import type { Matchable } from '@/features/discover/collections';

export type FromHome<R, D> = { placeId: string; recipes: R[]; dishes: D[] };

/** Dishes of the region the user comes from; of the whole country when the region has none. */
export function fromHome<R extends { match: Matchable }, D extends { match: Matchable }>(
  origin: Pick<Profile, 'originCountry' | 'originPlaceId'>,
  countries: readonly PlaceRow[],
  recipes: readonly R[],
  dishes: readonly D[],
): FromHome<R, D> | null {
  const country = countries.find((place) => place.isoCode === origin.originCountry);
  if (!origin.originCountry || !country) return null;
  for (const placeId of [origin.originPlaceId, country.id]) {
    if (!placeId) continue;
    const here = ({ match }: { match: Matchable }) => match.placeIds.includes(placeId);
    const found = { placeId, recipes: recipes.filter(here), dishes: dishes.filter(here) };
    if (found.recipes.length + found.dishes.length > 0) return found;
  }
  return null;
}

/** Languages the user cooks in come first; the others keep their order. */
export function cookingLanguagesFirst<L extends string>(
  all: readonly L[],
  cooking: readonly string[],
): L[] {
  return [
    ...all.filter((language) => cooking.includes(language)),
    ...all.filter((language) => !cooking.includes(language)),
  ];
}
