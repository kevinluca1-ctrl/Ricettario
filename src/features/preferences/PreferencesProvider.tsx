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
};

const DEFAULTS: Preferences = { showWwPoints: false, unitSystem: 'metric' };

type ContextValue = Preferences & {
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};

const PreferencesContext = createContext<ContextValue | null>(null);

const STORAGE: Record<keyof Preferences, string> = {
  showWwPoints: SETTING_KEYS.showWwPoints,
  unitSystem: SETTING_KEYS.unitSystem,
};

/** Small app preferences kept in device storage. Starts with defaults while loading. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);

  useEffect(() => {
    let active = true;
    void Promise.all([readSetting(STORAGE.showWwPoints), readSetting(STORAGE.unitSystem)]).then(
      ([ww, units]) => {
        if (!active) return;
        setPrefs((p) => ({
          ...p,
          ...(ww !== null ? { showWwPoints: ww === 'true' } : {}),
          ...(units === 'imperial' || units === 'metric' ? { unitSystem: units } : {}),
        }));
      },
    );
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
