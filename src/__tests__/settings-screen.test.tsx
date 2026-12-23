import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import SettingsScreen from '../../app/(tabs)/settings';
import SettingsSectionScreen from '../../app/settings/[section]';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { SETTINGS_SECTIONS } from '@/features/settings/sections';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
let mockSection = 'display';
jest.mock('expo-router', () => ({
  router: { push: (href: string) => mockPush(href) },
  useLocalSearchParams: () => ({ section: mockSection }),
  Stack: { Screen: () => null },
}));

const show = async (page: ReactNode) => {
  const language = await initI18n('system');
  await render(
    <LanguageProvider initialPreference="system" initialLanguage={language}>
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={await createTestDb()}>{page}</StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockPush.mockClear();
  mockSection = 'display';
});

it('is a short list of topics that each open a page of their own', async () => {
  await show(<SettingsScreen />);
  for (const { key } of SETTINGS_SECTIONS) {
    await fireEvent.press(screen.getByTestId(`settings-${key}`));
    expect(mockPush).toHaveBeenLastCalledWith(`/settings/${key}`);
  }
  await fireEvent.press(screen.getByTestId('settings-guide'));
  expect(mockPush).toHaveBeenLastCalledWith('/guide');
  expect(screen.getByTestId('settings-tour')).toBeTruthy();
  expect(screen.getByTestId('settings-dedication')).toHaveTextContent(/Für meine Mutter Sabrina/);
  expect(screen.getByTestId('settings-copyright')).toHaveTextContent(
    '© KEVIN L. FULKS-ANGIUS · 2026',
  );
});

it('switches the UI language and persists the choice', async () => {
  await show(<SettingsSectionScreen />);
  expect(screen.getByText('System (Deutsch)')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('settings-language'));
  await fireEvent.press(screen.getByTestId('language-it'));
  expect(screen.getByText('Lingua')).toBeTruthy();
  expect(await AsyncStorage.getItem(SETTING_KEYS.uiLanguage)).toBe('it');
});

it('chooses which recipe name is large, shown on an example', async () => {
  await show(<SettingsSectionScreen />);
  await act(async () => {
    fireEvent.press(screen.getByTestId('titles-local'));
  });
  expect(await AsyncStorage.getItem(SETTING_KEYS.titleFirst)).toBe('local');
  expect(screen.getByTestId('titles-example')).toHaveTextContent(/Murgh makhani$/);
});

it('switches the marked ingredients off', async () => {
  await show(<SettingsSectionScreen />);
  expect(screen.getByTestId('toggle-ingredient-pills').props.value).toBe(true);
  await act(async () => {
    fireEvent(screen.getByTestId('toggle-ingredient-pills'), 'valueChange', false);
  });
  expect(await AsyncStorage.getItem(SETTING_KEYS.ingredientPills)).toBe('false');
});

it('keeps backup and recycle bin together', async () => {
  mockSection = 'data';
  await show(<SettingsSectionScreen />);
  expect(screen.getByText('Deine Daten')).toBeTruthy();
  expect(screen.getByTestId('settings-trash')).toBeTruthy();
});
