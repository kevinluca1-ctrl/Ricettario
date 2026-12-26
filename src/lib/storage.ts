import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Small key/value store for settings. Failures never crash the app:
 * reads fall back to null, writes are best effort.
 */
export async function readSetting(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function writeSetting(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // Ignored on purpose: the in-memory value still applies for this session.
  }
}

export const SETTING_KEYS = {
  uiLanguage: 'settings.uiLanguage',
  welcomeSeen: 'welcome.seen',
  lastBackupAt: 'backup.lastBackupAt',
  autoBackup: 'backup.auto',
  showWwPoints: 'settings.showWwPoints',
  titleFirst: 'settings.titleFirst',
  recipeView: 'settings.recipeView',
  newsSeen: 'news.seen',
  ingredientPills: 'settings.ingredientPills',
  unitSystem: 'settings.unitSystem',
  onlineSuggestions: 'settings.onlineSuggestions',
  onlineNoticeSeen: 'settings.onlineNoticeSeen',
  aiOnImport: 'settings.aiOnImport',
  speechService: 'settings.speechService',
  aiUnlimited: 'account.aiUnlimited',
  aiDietConsent: 'settings.aiDietConsent',
  askPriceOnCheck: 'settings.askPriceOnCheck',
  scanRegion: 'settings.scanRegion',
  householdItems: 'settings.householdItems',
  seasonCountry: 'settings.seasonCountry',
  seasonRecent: 'discover.seasonRecent',
  discoverOrder: 'discover.order',
  discoverHidden: 'discover.hidden',
  pinnedCollections: 'discover.pinned',
  hiddenCollections: 'discover.hiddenCollections',
  guideDone: 'guide.done',
  guideHidden: 'guide.hidden',
  dietProfile: 'settings.dietProfile',
  avoidAllergens: 'settings.avoidAllergens',
  shoppingStoreId: 'settings.shoppingStoreId',
  updateCheck: 'settings.updateCheck',
  updateKnown: 'updates.known',
  updateTold: 'updates.told',
  feedbackAskedAt: 'feedback.askedAt',
  dismissedPhotoSuggestions: 'suggestions.dismissedPhotos',
} as const;
