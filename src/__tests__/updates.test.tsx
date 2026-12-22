import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import SettingsScreen from '../../app/(tabs)/settings';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { AboutSettings } from '@/features/settings/AboutSettings';
import * as installer from '@/features/updates/installer';
import { installedVersion, resetUpdates } from '@/features/updates/updates';
import { UpdateWatcher } from '@/features/updates/UpdateWatcher';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { REPOSITORY_URL } from '@/lib/project';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href) } }));
jest.mock('@/features/updates/installer', () => ({
  canInstall: jest.fn(() => true),
  clearDownloads: jest.fn(),
  downloadApk: jest.fn(),
  openInstaller: jest.fn(),
}));
const { canInstall, clearDownloads, downloadApk, openInstaller } = jest.mocked(installer);

const HOUR = 3_600_000;
const apk = `${REPOSITORY_URL}/releases/download/v99.0.0/ricettario-99.0.0.apk`;
const page = `${REPOSITORY_URL}/releases/tag/v99.0.0`;
const newer = {
  tag_name: 'v99.0.0',
  html_url: page,
  assets: [{ name: 'ricettario-99.0.0.apk', size: 60_000_000, browser_download_url: apk }],
};
const ask = jest.fn();
const answer = (body: unknown, status = 200) =>
  ask.mockResolvedValue({ ok: status < 400, status, json: async () => body });

const show = async (children: ReactNode) => {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={await createTestDb()}>{children}</StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
};
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));
const known = async () => JSON.parse((await AsyncStorage.getItem(SETTING_KEYS.updateKnown))!);

let openURL: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  canInstall.mockReturnValue(true);
  resetUpdates();
  globalThis.fetch = ask as unknown as typeof fetch;
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

describe('the page about the app', () => {
  it('finds a newer version, loads it with progress and opens the installer', async () => {
    answer(newer);
    let finish: (uri: string) => void = () => undefined;
    downloadApk.mockImplementation((_file, onShare) => {
      onShare(0.42);
      return new Promise((resolve) => (finish = resolve));
    });
    await show(<AboutSettings />);
    expect(screen.queryByTestId('update-offer')).toBeNull();
    await press('update-check');
    // Nothing about the user or the app goes along.
    expect(ask.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/kevinluca1-ctrl/Ricettario/releases/latest',
    );
    expect(Object.keys(ask.mock.calls[0][1].headers)).toEqual(['Accept']);
    expect(screen.getByTestId('update-offer')).toHaveTextContent(/Version 99\.0\.0 is here/);

    await press('update-install');
    expect(screen.getByTestId('update-progress')).toHaveTextContent('Downloading: 42%');
    await act(async () => finish('file:///cache/update/ricettario.apk'));
    expect(openInstaller).toHaveBeenCalledWith('file:///cache/update/ricettario.apk');

    // Refused in Android's window: the file is still there and is not loaded again.
    await press('update-install');
    expect(downloadApk).toHaveBeenCalledTimes(1);
    expect(openInstaller).toHaveBeenCalledTimes(2);
  });

  it('says when everything is up to date, also before the first release', async () => {
    answer({ message: 'Not Found' }, 404);
    await show(<AboutSettings />);
    await press('update-check');
    expect(screen.getByText(/You have the newest version/)).toBeTruthy();
    expect((await known()).release).toBeNull();
  });

  it('says when GitHub cannot be reached and keeps what it knew', async () => {
    answer(newer);
    await show(<AboutSettings />);
    await press('update-check');
    ask.mockRejectedValue(new TypeError('Network request failed'));
    await press('update-check');
    expect(screen.getByText(/GitHub cannot be reached/)).toBeTruthy();
    expect(screen.getByTestId('update-offer')).toBeTruthy();
    answer({ message: 'rate limit' }, 403);
    await press('update-check');
    expect(screen.getByText(/GitHub cannot be reached/)).toBeTruthy();
  });

  it('can be stopped, and offers the page on GitHub when loading fails', async () => {
    answer(newer);
    downloadApk.mockImplementation(
      (_file, _onShare, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('stopped'))),
        ),
    );
    await show(<AboutSettings />);
    await press('update-check');
    await press('update-install');
    await press('update-cancel');
    expect(screen.queryByTestId('update-failed')).toBeNull();
    expect(openInstaller).not.toHaveBeenCalled();

    downloadApk.mockRejectedValue(new Error('no room'));
    await press('update-install');
    expect(screen.getByTestId('update-failed')).toBeTruthy();
    await press('update-news');
    expect(openURL).toHaveBeenCalledWith(page);
  });

  it('opens the page of the release where the app cannot install by itself', async () => {
    canInstall.mockReturnValue(false);
    answer(newer);
    await show(<AboutSettings />);
    await press('update-check');
    await press('update-install');
    expect(downloadApk).not.toHaveBeenCalled();
    expect(openURL).toHaveBeenCalledWith(page);
  });
});

describe('the daily look', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] }));
  afterEach(() => jest.useRealTimers());
  const start = async () => {
    await show(<UpdateWatcher active />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(6000);
    });
  };
  const checked = (hoursAgo: number, release: unknown = null) =>
    AsyncStorage.setItem(
      SETTING_KEYS.updateKnown,
      JSON.stringify({ checkedAt: Date.now() - hoursAgo * HOUR, release }),
    );

  it('asks nobody on the first day', async () => {
    await start();
    expect(ask).not.toHaveBeenCalled();
    expect((await known()).release).toBeNull();
  });

  it('tells about a new version once and leads to it', async () => {
    answer(newer);
    await checked(30);
    await start();
    expect(screen.getByText('Version 99.0.0 is here')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Show')));
    expect(mockPush).toHaveBeenCalledWith('/settings/about');
    screen.unmount();

    await checked(30);
    await start();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Version 99.0.0 is here')).toBeNull();
  });

  it('waits a day between two looks and stays quiet when switched off', async () => {
    answer(newer);
    await checked(3);
    await start();
    expect(ask).not.toHaveBeenCalled();
    screen.unmount();
    await checked(48);
    await AsyncStorage.setItem(SETTING_KEYS.updateCheck, 'false');
    await start();
    expect(ask).not.toHaveBeenCalled();
  });

  it('forgets the version found before once it is installed, and clears the file', async () => {
    await checked(3, { version: installedVersion(), page, apk: null });
    await start();
    expect(clearDownloads).toHaveBeenCalled();
  });
});

it('shows a waiting version in the list of settings', async () => {
  await AsyncStorage.setItem(
    SETTING_KEYS.updateKnown,
    JSON.stringify({
      checkedAt: Date.now(),
      release: { version: '99.0.0', page, apk: { url: apk, size: 1 } },
    }),
  );
  await show(
    <>
      <SettingsScreen />
      <AboutSettings />
    </>,
  );
  expect(screen.getAllByText(/Version 99\.0\.0 is here/).length).toBeGreaterThan(1);
});
