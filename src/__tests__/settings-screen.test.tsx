import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import SettingsScreen from '../../app/(tabs)/settings';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

it('switches the UI language and persists the choice', async () => {
  await AsyncStorage.clear();
  const language = await initI18n('system');

  await render(
    <LanguageProvider initialPreference="system" initialLanguage={language}>
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={await createTestDb()}>
          <SettingsScreen />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );

  expect(screen.getByText('Sprache')).toBeTruthy();
  expect(screen.getByText('System (Deutsch)')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('settings-language'));
  await fireEvent.press(screen.getByTestId('language-it'));

  expect(screen.getByText('Lingua')).toBeTruthy();
  // The backup section follows the language too.
  expect(screen.getByText('Crea backup')).toBeTruthy();
  expect(screen.getByText(/Nessun backup creato finora\./)).toBeTruthy();
  expect(await AsyncStorage.getItem(SETTING_KEYS.uiLanguage)).toBe('it');
  // At the very bottom, in the chosen language.
  expect(screen.getByTestId('settings-dedication')).toHaveTextContent(/Per mia madre Sabrina/);
  expect(screen.getByTestId('settings-copyright')).toHaveTextContent(
    '© KEVIN L. FULKS-ANGIUS · 2026',
  );
  expect(screen.getByTestId('settings-tour')).toBeTruthy();
});
