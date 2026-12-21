import { DEFAULT_REGION, LOOKUP_REGIONS, type LookupRegion } from '@/features/barcode/regions';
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
  /** Offer to enter the price when an item is checked off the shopping list (Phase 8). */
  askPriceOnCheck: boolean;
  /** Region the barcode lookup prefers names from. The code itself means the same everywhere. */
  scanRegion: LookupRegion;
};

const DEFAULTS: Preferences = {
  showWwPoints: false,
  unitSystem: 'metric',
  onlineSuggestions: true,
  onlineNoticeSeen: false,
  aiOnImport: true,
  askPriceOnCheck: true,
  scanRegion: DEFAULT_REGION,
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
  askPriceOnCheck: SETTING_KEYS.askPriceOnCheck,
  scanRegion: SETTING_KEYS.scanRegion,
};

const BOOLEAN_KEYS = [
  'showWwPoints',
  'onlineSuggestions',
  'onlineNoticeSeen',
  'aiOnImport',
  'askPriceOnCheck',
] as const;

/** Small app preferences kept in device storage. Starts with defaults while loading. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);

  useEffect(() => {
    let active = true;
    void Promise.all([
      readSetting(STORAGE.unitSystem),
      readSetting(STORAGE.scanRegion),
      ...BOOLEAN_KEYS.map((key) => readSetting(STORAGE[key])),
    ]).then(([units, region, ...flags]) => {
      if (!active) return;
      const stored: Partial<Preferences> = {};
      BOOLEAN_KEYS.forEach((key, index) => {
        const value = flags[index];
        if (value !== null && value !== undefined) stored[key] = value === 'true';
      });
      const known = LOOKUP_REGIONS.find((r) => r === region);
      if (known) stored.scanRegion = known;
      if (units === 'imperial' || units === 'metric') stored.unitSystem = units;
      setPrefs((p) => ({ ...p, ...stored }));
    });
    return () => {
      active = false;
    };
  }, []);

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
