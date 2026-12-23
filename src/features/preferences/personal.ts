// The settings that describe the person and not the phone. They travel in a backup, so the
// allergens someone avoids and the way they arranged Discover are not lost on a new phone.
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';

const PERSONAL = {
  dietProfile: SETTING_KEYS.dietProfile,
  avoidAllergens: SETTING_KEYS.avoidAllergens,
  titleFirst: SETTING_KEYS.titleFirst,
  ingredientPills: SETTING_KEYS.ingredientPills,
  seasonCountry: SETTING_KEYS.seasonCountry,
  seasonRecent: SETTING_KEYS.seasonRecent,
  discoverOrder: SETTING_KEYS.discoverOrder,
  discoverHidden: SETTING_KEYS.discoverHidden,
  pinnedCollections: SETTING_KEYS.pinnedCollections,
  hiddenCollections: SETTING_KEYS.hiddenCollections,
} as const;
const NAMES = Object.keys(PERSONAL) as (keyof typeof PERSONAL)[];

const listeners = new Set<() => void>();

/** Calls back after a restore changed these settings. */
export function onPersonalSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Only what was ever set: a restore then never clears allergens by accident. */
export async function readPersonalSettings(): Promise<Record<string, string>> {
  const values = await Promise.all(NAMES.map((name) => readSetting(PERSONAL[name])));
  return Object.fromEntries(
    NAMES.flatMap((name, index) => {
      const value = values[index];
      return value === null || value === undefined ? [] : [[name, value]];
    }),
  );
}

/** A backup from before this has none: what is set on the phone then stays. */
export async function writePersonalSettings(
  settings: Readonly<Record<string, string>> | undefined,
): Promise<void> {
  if (!settings) return;
  for (const name of NAMES) {
    const value = settings[name];
    if (value !== undefined) await writeSetting(PERSONAL[name], value);
  }
  for (const listener of listeners) listener();
}
