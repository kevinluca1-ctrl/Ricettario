import { useState } from 'react';

import { usePreferences } from '@/features/preferences/PreferencesProvider';

import { hasDiet, NO_DIET, type DietWords } from './dietWords';
import { useDietProfile } from './useDietProfile';

type Go = (words: DietWords) => void;

/** The open question, for DietConsentDialog. */
export type DietQuestion = {
  visible: boolean;
  words: DietWords;
  onAnswer: (yes: boolean) => void;
  onDismiss: () => void;
};

/**
 * The only way for diet and allergies to the AI (docs/adr/0035): `withDiet` hands them over after
 * a yes, and nothing in their place after a no. As long as nobody has answered, it asks first;
 * closing the question starts nothing.
 */
export function useDietConsent() {
  const profile = useDietProfile();
  const { aiDietConsent: consent, setPreference } = usePreferences();
  const [waiting, setWaiting] = useState<{ go: Go | null } | null>(null);
  const words: DietWords = { diets: profile.diets, without: profile.without };

  const withDiet = (go: Go) => {
    if (!hasDiet(words) || consent === 'no') go(NO_DIET);
    else if (consent === 'yes') go(words);
    else setWaiting({ go });
  };
  const question: DietQuestion = {
    visible: waiting !== null,
    words,
    onAnswer: (yes) => {
      setPreference('aiDietConsent', yes ? 'yes' : 'no');
      setWaiting(null);
      waiting?.go?.(yes ? words : NO_DIET);
    },
    onDismiss: () => setWaiting(null),
  };
  return { profile, consent, withDiet, ask: () => setWaiting({ go: null }), question };
}
