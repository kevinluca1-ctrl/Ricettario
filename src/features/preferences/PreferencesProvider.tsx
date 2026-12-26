import { DEFAULT_REGION, LOOKUP_REGIONS, type LookupRegion } from '@/features/barcode/regions';
import { ALLERGENS, type Allergen } from '@/db/schema/types';
import { isSeasonCountry, type SeasonCountry } from '@/features/discover/season';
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

import { TITLE_FIRST, type TitleFirst } from '@/features/titles/titles';
import type { UnitSystem } from '@/features/scaling/units';

import { onPersonalSettings } from './personal';

export type Preferences = {
  /** Show the estimated WW points in the nutrition section. Off by default. */
  showWwPoints: boolean;
  /** Which name of a recipe is shown large: in the language of the app, or the local one. */
  titleFirst: TitleFirst;
  /** The recipes on the first page: large photos, or a list. */
  recipeView: 'photos' | 'list';
  /** Mark the ingredients in the steps, with their icon. */
  ingredientPills: boolean;
  /** How amounts are shown. Recipes are always stored in metric. */
  unitSystem: UnitSystem;
  /** Look typed dish names up on Wikidata (D12: on by default). */
  onlineSuggestions: boolean;
  /** The one-time notice about online suggestions was answered. Nothing is sent before. */
  onlineNoticeSeen: boolean;
  /** Let the AI fill gaps while a TheMealDB recipe is imported (Phase 4b). On by default. */
  aiOnImport: boolean;
  /** Whether diet and allergies may go to the AI. Nobody was asked: nothing is sent (ADR-0035). */
  aiDietConsent: 'ask' | 'yes' | 'no';
  /** The phone's speech service may be used; it can send the audio to its maker. Off by default. */
  speechService: boolean;
  /** Ask GitHub once a day whether there is a newer version of the app. On by default. */
  updateCheck: boolean;
  /** Offer to enter the price when an item is checked off the shopping list (Phase 8). */
  askPriceOnCheck: boolean;
  /** Region the barcode lookup prefers names from. The code itself means the same everywhere. */
  scanRegion: LookupRegion;
  /** Track non-food consumables (cleaning, toilet paper): ask when first seen, on, or off. */
  householdItems: HouseholdMode;
  /** The shop the list is sorted for; empty for any shop. */
  shoppingStoreId: string;
  /** Whose harvest calendar "in season" shows; empty for the country the user lives in. */
  seasonCountry: SeasonCountry | '';
  /** Calendars looked at before, latest first. */
  seasonRecent: readonly string[];
  /** Sections of Discover in the user's order, and the ones switched off. */
  discoverOrder: readonly string[];
  discoverHidden: readonly string[];
  /** Collections that always, or never, stand on Discover. */
  pinnedCollections: readonly string[];
  hiddenCollections: readonly string[];
  /** Diets the user follows (F47): preselected in the recipe list and in Discover. */
  dietProfile: readonly string[];
  /** Chapters of the first steps that were finished, and whether the card for them is put away. */
  guideDone: readonly string[];
  guideHidden: boolean;
  /** Allergens the user avoids. */
  avoidAllergens: readonly Allergen[];
};

const DEFAULTS: Preferences = {
  showWwPoints: false,
  titleFirst: 'translated',
  recipeView: 'photos',
  ingredientPills: true,
  unitSystem: 'metric',
  onlineSuggestions: true,
  onlineNoticeSeen: false,
  aiOnImport: true,
  aiDietConsent: 'ask',
  speechService: false,
  updateCheck: true,
  askPriceOnCheck: true,
  scanRegion: DEFAULT_REGION,
  householdItems: 'ask',
  shoppingStoreId: '',
  seasonCountry: '',
  seasonRecent: [],
  discoverOrder: [],
  discoverHidden: [],
  pinnedCollections: [],
  hiddenCollections: [],
  dietProfile: [],
  guideDone: [],
  guideHidden: false,
  avoidAllergens: [],
};

type ContextValue = Preferences & {
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};

const PreferencesContext = createContext<ContextValue | null>(null);

const STORAGE: Record<keyof Preferences, string> = {
  showWwPoints: SETTING_KEYS.showWwPoints,
  titleFirst: SETTING_KEYS.titleFirst,
  recipeView: SETTING_KEYS.recipeView,
  ingredientPills: SETTING_KEYS.ingredientPills,
  unitSystem: SETTING_KEYS.unitSystem,
  onlineSuggestions: SETTING_KEYS.onlineSuggestions,
  onlineNoticeSeen: SETTING_KEYS.onlineNoticeSeen,
  aiOnImport: SETTING_KEYS.aiOnImport,
  aiDietConsent: SETTING_KEYS.aiDietConsent,
  speechService: SETTING_KEYS.speechService,
  updateCheck: SETTING_KEYS.updateCheck,
  askPriceOnCheck: SETTING_KEYS.askPriceOnCheck,
  scanRegion: SETTING_KEYS.scanRegion,
  householdItems: SETTING_KEYS.householdItems,
  shoppingStoreId: SETTING_KEYS.shoppingStoreId,
  seasonCountry: SETTING_KEYS.seasonCountry,
  seasonRecent: SETTING_KEYS.seasonRecent,
  discoverOrder: SETTING_KEYS.discoverOrder,
  discoverHidden: SETTING_KEYS.discoverHidden,
  pinnedCollections: SETTING_KEYS.pinnedCollections,
  hiddenCollections: SETTING_KEYS.hiddenCollections,
  dietProfile: SETTING_KEYS.dietProfile,
  guideDone: SETTING_KEYS.guideDone,
  guideHidden: SETTING_KEYS.guideHidden,
  avoidAllergens: SETTING_KEYS.avoidAllergens,
};

const BOOLEAN_KEYS = [
  'showWwPoints',
  'ingredientPills',
  'onlineSuggestions',
  'onlineNoticeSeen',
  'aiOnImport',
  'speechService',
  'updateCheck',
  'askPriceOnCheck',
  'guideHidden',
] as const;

/** Lists of ids, stored with commas between them. */
const LIST_KEYS = [
  'dietProfile',
  'seasonRecent',
  'discoverOrder',
  'discoverHidden',
  'pinnedCollections',
  'hiddenCollections',
  'guideDone',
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
      readSetting(STORAGE.titleFirst),
      readSetting(STORAGE.unitSystem),
      readSetting(STORAGE.scanRegion),
      readSetting(STORAGE.householdItems),
      readSetting(STORAGE.shoppingStoreId),
      readSetting(STORAGE.seasonCountry),
      readSetting(STORAGE.avoidAllergens),
      readSetting(STORAGE.aiDietConsent),
      readSetting(STORAGE.recipeView),
      Promise.all(LIST_KEYS.map((key) => readSetting(STORAGE[key]))),
      ...BOOLEAN_KEYS.map((key) => readSetting(STORAGE[key])),
    ]).then(
      ([first, units, region, household, shop, season, avoid, consent, view, lists, ...flags]) => {
        if (!active) return;
        const stored: Partial<Preferences> = {};
        BOOLEAN_KEYS.forEach((key, index) => {
          const value = flags[index];
          if (value !== null && value !== undefined) stored[key] = value === 'true';
        });
        const order = TITLE_FIRST.find((option) => option === first);
        if (order) stored.titleFirst = order;
        const known = LOOKUP_REGIONS.find((r) => r === region);
        if (known) stored.scanRegion = known;
        if (household === 'ask' || household === 'on' || household === 'off') {
          stored.householdItems = household;
        }
        if (view === 'list') stored.recipeView = view;
        if (consent === 'yes' || consent === 'no') stored.aiDietConsent = consent;
        if (season && isSeasonCountry(season)) stored.seasonCountry = season;
        LIST_KEYS.forEach((key, index) => {
          const value = lists[index];
          if (value !== null && value !== undefined) stored[key] = value ? value.split(',') : [];
        });
        if (avoid !== null) {
          const listed = avoid.split(',');
          stored.avoidAllergens = ALLERGENS.filter((allergen) => listed.includes(allergen));
        }
        if (shop) stored.shoppingStoreId = shop;
        if (units === 'imperial' || units === 'metric') stored.unitSystem = units;
        setPrefs((p) => ({ ...p, ...stored }));
      },
    );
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
