import { useCallback, useMemo } from 'react';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { indexPlaces, listPlaces, placePathLabel } from '@/db/repositories/atlas';
import { useLanguage } from '@/i18n/LanguageProvider';

/** Places with labels in the UI language. */
export function useAtlas() {
  const { language } = useLanguage();
  const placeRows = useCatalogQuery('places', listPlaces);
  const places = useMemo(() => indexPlaces(placeRows, language), [placeRows, language]);

  const placeName = useCallback(
    (id: string) => {
      const place = places.byId.get(id);
      return place ? localizedName(place.names, language) : id;
    },
    [places, language],
  );
  const placePath = useCallback(
    (id: string) => placePathLabel(places, id, language),
    [places, language],
  );

  return { language, places, placeName, placePath };
}
