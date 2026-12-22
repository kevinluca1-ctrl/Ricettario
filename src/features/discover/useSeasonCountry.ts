import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { usePreferences } from '@/features/preferences/PreferencesProvider';

import { calendarFor, quickCountries, type SeasonCountry } from './season';

/** Whose harvest calendar is shown: the chosen one, else the one for where the user lives. */
export function useSeasonCountry() {
  const { seasonCountry, seasonRecent, setPreference } = usePreferences();
  const { homeCountry } = useDbQuery(getProfile);
  const home = calendarFor(homeCountry);
  const country = seasonCountry || home.country;
  const choose = (next: SeasonCountry) => {
    setPreference('seasonCountry', next);
    setPreference(
      'seasonRecent',
      [next, ...seasonRecent.filter((code) => code !== next)].slice(0, 3),
    );
  };
  return {
    country,
    quick: quickCountries(country, home.country, seasonRecent),
    /** The country the user lives in, when it has no calendar and a neighbour's is shown. */
    missing: !home.exact && country === home.country ? homeCountry : null,
    choose,
  };
}
