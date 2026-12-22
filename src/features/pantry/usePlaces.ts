import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { currentHomeId, listHomes, type HomeRow, type PlaceRow } from '@/db/repositories/homes';

import { pickPlace, placeKey, type PlaceLike, type WhereToPut } from './homes';

export type Places = {
  homes: HomeRow[];
  /** The home on screen; null while all are shown. */
  home: HomeRow | null;
  /** Several homes exist, so their names matter. */
  several: boolean;
  /** Places of the home on screen, or of all homes. */
  places: PlaceRow[];
  homeName: (home: HomeRow) => string;
  /** "Freezer, Basement"; with the home in front while all homes are shown. */
  placeName: (place: PlaceLike, withHome?: boolean) => string;
  /** The same for an id; null when there is no such place. */
  nameOf: (placeId: string | null) => string | null;
  /** Where something will go: the chosen place, or the usual one of that kind. */
  textFor: (where: WhereToPut) => string;
  keyOf: (place: PlaceLike) => string;
};

/** Homes and storage places with the names to show for them. */
export function usePlaces(): Places {
  const { t } = useTranslation('pantry');
  const homes = useDbQuery(listHomes);
  const currentId = useDbQuery(currentHomeId);
  const home = homes.find((row) => row.id === currentId) ?? null;
  const all = homes.flatMap((row) => row.places);
  const places = home ? home.places : all;
  const homeName = (row: HomeRow) => row.name || t('homes.unnamed');
  const placeName = (place: PlaceLike, withHome = home === null) => {
    const own = place.name ?? t(`locations.${place.kind}`);
    const where = place.spot ? t('homes.placeAt', { place: own, spot: place.spot }) : own;
    const owner = homes.find((row) => row.id === place.homeId);
    return withHome && homes.length > 1 && owner ? `${homeName(owner)}: ${where}` : where;
  };
  return {
    homes,
    home,
    several: homes.length > 1,
    places,
    homeName,
    placeName,
    nameOf: (placeId) => {
      const place = all.find((row) => row.id === placeId);
      return place ? placeName(place) : null;
    },
    textFor: (where) => {
      const place = pickPlace(places, where);
      return place ? placeName(place) : t(`locations.${where.location}`);
    },
    keyOf: (place) => placeKey(places, place),
  };
}
