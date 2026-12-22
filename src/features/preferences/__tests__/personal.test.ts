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

  it('an old backup without them, or with an unknown one, clears nothing', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.avoidAllergens, 'nuts');
    await writePersonalSettings(undefined);
    await writePersonalSettings({ dietProfile: 'vegan', other: 'x' });
    expect(await readPersonalSettings()).toEqual({ avoidAllergens: 'nuts', dietProfile: 'vegan' });
  });
});
