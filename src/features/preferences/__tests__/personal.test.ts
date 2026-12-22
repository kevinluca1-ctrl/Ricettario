import AsyncStorage from '@react-native-async-storage/async-storage';

import { SETTING_KEYS } from '@/lib/storage';

import { onPersonalSettings, readPersonalSettings, writePersonalSettings } from '../personal';

describe('settings that travel in a backup', () => {
  beforeEach(() => AsyncStorage.clear());

  it('carries diet and allergens and tells the app about it', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.avoidAllergens, 'nuts,fish');
    const saved = await readPersonalSettings();
    expect(saved).toEqual({ avoidAllergens: 'nuts,fish' });
    await AsyncStorage.clear();
    const heard = jest.fn();
    const stop = onPersonalSettings(heard);
    await writePersonalSettings(saved);
    stop();
    expect(await readPersonalSettings()).toEqual(saved);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('carries how Discover was arranged', async () => {
    const arranged = {
      seasonCountry: 'es',
      discoverOrder: 'atlas,tonight',
      discoverHidden: 'season',
      pinnedCollections: 'cuisine.thai',
      hiddenCollections: 'christmas',
    };
    await writePersonalSettings(arranged);
    expect(await AsyncStorage.getItem(SETTING_KEYS.discoverOrder)).toBe('atlas,tonight');
    expect(await readPersonalSettings()).toEqual(arranged);
  });

  it('an old backup without them, or with an unknown one, clears nothing', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.avoidAllergens, 'nuts');
    await writePersonalSettings(undefined);
    await writePersonalSettings({ dietProfile: 'vegan', other: 'x' });
    expect(await readPersonalSettings()).toEqual({ avoidAllergens: 'nuts', dietProfile: 'vegan' });
  });
});
