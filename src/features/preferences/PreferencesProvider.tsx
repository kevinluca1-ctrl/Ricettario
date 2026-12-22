import { DEFAULT_REGION, LOOKUP_REGIONS, type LookupRegion } from '@/features/barcode/regions';
import { ALLERGENS, type Allergen } from '@/db/schema/types';
import type { SeasonCountry } from '@/features/discover/season';
import type { HouseholdMode } from '@/features/receipt/receipt';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';

import type { UnitSystem } from '@/features/scaling/units';

import { onPersonalSettings } from './personal';

export type Preferences = {
  /** Show the estimated WW points in the nutrition section. Off by default. */
  showWwPoints: boolean;
  /** How amounts are shown. Recipes are always stored in metric. */
  unitSystem: UnitSystem;
  /** Look typed dish names up on Wikidata (D12: on by default). */
  onlineSuggestions: boolean;
  /** The one-time notice about online suggestions was answered. Nothing is sent before. */
  onlineNoticeSeen: boolean;
  /** Let the AI fill gaps while a TheMealDB recipe is imported (Phase 4b). On by default. */
  aiOnImport: boolean;
  /** The phone's speech service may be used; it can send the audio to its maker. Off by default. */
  speechService: boolean;
  /** Offer to enter the price when an item is checked off the shopping list (Phase 8). */
  askPriceOnCheck: boolean;
  /** Region the barcode lookup prefers names from. The code itself means the same everywhere. */
  scanRegion: LookupRegion;
  /** Track non-food consumables (cleaning, toilet paper): ask when first seen, on, or off. */
  householdItems: HouseholdMode;
  /** The shop the list is sorted for; empty for any shop. */
  shoppingStoreId: string;
  /** Whose harvest calendar "in season" shows. */
  seasonCountry: SeasonCountry;
  /** Diets the user follows (F47): preselected in the recipe list and in Discover. */
  dietProfile: readonly string[];
  /** Allergens the user avoids. */
  avoidAllergens: readonly Allergen[];
};

const DEFAULTS: Preferences = {
  showWwPoints: false,
  unitSystem: 'metric',
  onlineSuggestions: true,
  onlineNoticeSeen: false,
  aiOnImport: true,
  speechService: false,
  askPriceOnCheck: true,
  scanRegion: DEFAULT_REGION,
  householdItems: 'ask',
  shoppingStoreId: '',
  seasonCountry: 'de',
  dietProfile: [],
  avoidAllergens: [],
};

type ContextValue = Preferences & {
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};

const PreferencesContext = createContext<ContextValue | null>(null);

const STORAGE: Record<keyof Preferences, string> = {
  showWwPoints: SETTING_KEYS.showWwPoints,
  unitSystem: SETTING_KEYS.unitSystem,
  onlineSuggestions: SETTING_KEYS.onlineSuggestions,
  onlineNoticeSeen: SETTING_KEYS.onlineNoticeSeen,
  aiOnImport: SETTING_KEYS.aiOnImport,
  speechService: SETTING_KEYS.speechService,
  askPriceOnCheck: SETTING_KEYS.askPriceOnCheck,
  scanRegion: SETTING_KEYS.scanRegion,
  householdItems: SETTING_KEYS.householdItems,
  shoppingStoreId: SETTING_KEYS.shoppingStoreId,
  seasonCountry: SETTING_KEYS.seasonCountry,
  dietProfile: SETTING_KEYS.dietProfile,
  avoidAllergens: SETTING_KEYS.avoidAllergens,
};

const BOOLEAN_KEYS = [
  'showWwPoints',
  'onlineSuggestions',
  'onlineNoticeSeen',
  'aiOnImport',
  'speechService',
  'askPriceOnCheck',
] as const;

/** Small app preferences kept in device storage. Starts with defaults while loading. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);

  // A restored backup brings its own diet and allergens: read everything again.
  const [restores, setRestores] = useState(0);
  useEffect(() => onPersonalSettings(() => setRestores((n) => n + 1)), []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      readSetting(STORAGE.unitSystem),
      readSetting(STORAGE.scanRegion),
      readSetting(STORAGE.householdItems),
      readSetting(STORAGE.shoppingStoreId),
      readSetting(STORAGE.seasonCountry),
      readSetting(STORAGE.dietProfile),
      readSetting(STORAGE.avoidAllergens),
      ...BOOLEAN_KEYS.map((key) => readSetting(STORAGE[key])),
    ]).then(([units, region, household, shop, season, diets, avoid, ...flags]) => {
      if (!active) return;
      const stored: Partial<Preferences> = {};
      BOOLEAN_KEYS.forEach((key, index) => {
        const value = flags[index];
        if (value !== null && value !== undefined) stored[key] = value === 'true';
      });
      const known = LOOKUP_REGIONS.find((r) => r === region);
      if (known) stored.scanRegion = known;
      if (household === 'ask' || household === 'on' || household === 'off') {
        stored.householdItems = household;
      }
      if (season === 'de' || season === 'it') stored.seasonCountry = season;
      if (diets !== null) stored.dietProfile = diets ? diets.split(',') : [];
      if (avoid !== null) {
        const listed = avoid.split(',');
        stored.avoidAllergens = ALLERGENS.filter((allergen) => listed.includes(allergen));
      }
      if (shop) stored.shoppingStoreId = shop;
      if (units === 'imperial' || units === 'metric') stored.unitSystem = units;
      setPrefs((p) => ({ ...p, ...stored }));
    });
    return () => {
      active = false;
    };
  }, [restores]);

  const setPreference = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
      setPrefs((p) => ({ ...p, [key]: value }));
      void writeSetting(STORAGE[key], String(value));
    },
    [],
  );

  const value = useMemo(() => ({ ...prefs, setPreference }), [prefs, setPreference]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

/** Preferences, or the defaults outside the provider (e.g. in component tests). */
export function usePreferences(): ContextValue {
  return useContext(PreferencesContext) ?? { ...DEFAULTS, setPreference: () => undefined };
}
