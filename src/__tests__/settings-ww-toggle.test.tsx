import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { DisplaySettings } from '@/features/settings/DisplaySettings';
import { OnlineSettings } from '@/features/settings/OnlineSettings';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

it('remembers the WW points switch', async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={await createTestDb()}>
            <DisplaySettings />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
  expect(screen.getByText('Show estimated WW points')).toBeTruthy();
  await act(async () => {
    fireEvent(screen.getByTestId('toggle-ww-points'), 'valueChange', true);
  });
  expect(await AsyncStorage.getItem(SETTING_KEYS.showWwPoints)).toBe('true');
});

it('turns online suggestions off and counts that as the notice answered', async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={await createTestDb()}>
            <OnlineSettings />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
  // D12: on by default.
  expect(screen.getByTestId('toggle-online-suggestions').props.value).toBe(true);
  await act(async () => {
    fireEvent(screen.getByTestId('toggle-online-suggestions'), 'valueChange', false);
  });
  expect(await AsyncStorage.getItem(SETTING_KEYS.onlineSuggestions)).toBe('false');
  expect(await AsyncStorage.getItem(SETTING_KEYS.onlineNoticeSeen)).toBe('true');
});
