import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useShareIntent } from 'expo-share-intent';
import { useEffect } from 'react';

import { classifyShare, setPendingShare } from './shared';

// Expo Go cannot register as a share target: the native module is only there in a development build.
const AVAILABLE = Constants.executionEnvironment !== 'storeClient';

/**
 * Renders nothing. When another app shares a link, text, PDF, Word file or photos to
 * Ricettario, opens the import screen with it (F60). Nothing is read or sent until the
 * user taps on the import screen.
 */
export function ShareIntentBridge() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({
    disabled: !AVAILABLE,
  });
  useEffect(() => {
    if (!hasShareIntent) return;
    const item = classifyShare(shareIntent);
    resetShareIntent();
    if (!item) return;
    setPendingShare(item);
    router.navigate('/recipe/import');
  }, [hasShareIntent, shareIntent, resetShareIntent]);
  return null;
}
