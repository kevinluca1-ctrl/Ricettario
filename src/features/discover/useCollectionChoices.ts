import { usePreferences } from '@/features/preferences/PreferencesProvider';

const toggled = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((other) => other !== id) : [...list, id];

/** Which collections the user pinned to Discover or does not want there. Never both. */
export function useCollectionChoices() {
  const { pinnedCollections: pinned, hiddenCollections: hidden, setPreference } = usePreferences();
  const without = (list: readonly string[], id: string) => list.filter((other) => other !== id);
  return {
    pinned,
    hidden,
    togglePin: (id: string) => {
      setPreference('pinnedCollections', toggled(pinned, id));
      setPreference('hiddenCollections', without(hidden, id));
    },
    toggleHidden: (id: string) => {
      setPreference('hiddenCollections', toggled(hidden, id));
      setPreference('pinnedCollections', without(pinned, id));
    },
    forget: (id: string) => {
      setPreference('pinnedCollections', without(pinned, id));
      setPreference('hiddenCollections', without(hidden, id));
    },
  };
}
