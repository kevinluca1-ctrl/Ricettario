import { useCallback, useMemo } from 'react';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { indexPlaces, listPlaces, listThemes, placePathLabel } from '@/db/repositories/atlas';
import { useLanguage } from '@/i18n/LanguageProvider';

/** Places and themes with labels in the UI language. */
export function useAtlas() {
  const { language } = useLanguage();
  const placeRows = useCatalogQuery('places', listPlaces);
  const themes = useCatalogQuery('themes', listThemes);
  const places = useMemo(() => indexPlaces(placeRows, language), [placeRows, language]);
  const themesById = useMemo(() => new Map(themes.map((theme) => [theme.id, theme])), [themes]);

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
  const themeName = useCallback(
    (id: string) => {
      const theme = themesById.get(id);
      return theme ? localizedName(theme.names, language) : id;
    },
    [themesById, language],
  );

  return { language, places, themes, placeName, placePath, themeName };
}
