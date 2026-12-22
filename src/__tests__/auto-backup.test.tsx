import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import type { AutoBackupState } from '@/features/backup/autoBackup';
import { resetAutoBackupStore } from '@/features/backup/autoBackupRunner';
import { AutoBackupSection } from '@/features/backup/AutoBackupSection';
import { AutoBackupWatcher } from '@/features/backup/AutoBackupWatcher';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

let mockContent: Uint8Array = new Uint8Array();
let mockRefuses = false;

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  digestStringAsync: async (_: string, text: string) => String(text.length),
}));
jest.mock('expo-file-system', () => {
  class MockFile {
    uri = 'content://drive/document/1';
    exists = true;
    static pickFileAsync = async () => ({ canceled: false, result: new MockFile() });
    bytes = async () => mockContent;
    open() {
      if (mockRefuses) throw new Error('no permission');
      return {
        writeBytes: async (bytes: Uint8Array) => {
          mockContent = bytes;
        },
        close: () => undefined,
      };
    }
  }
  return { File: MockFile, FileMode: { Truncate: 'wt' }, Directory: jest.fn(), Paths: {} };
});

const saved: AutoBackupState = {
  uri: 'content://drive/document/1',
  every: 'week',
  savedAt: 1_700_000_000_000,
  checkedAt: 1_700_000_000_000,
  fingerprint: null,
  recipes: 0,
  problem: null,
};

let db: AppDb;
const show = (what: 'section' | 'watcher') =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          {what === 'section' ? <AutoBackupSection /> : <AutoBackupWatcher />}
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
const press = (id: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(id));
  });
const stored = async () =>
  JSON.parse((await AsyncStorage.getItem(SETTING_KEYS.autoBackup)) ?? 'null') as AutoBackupState;

beforeEach(async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.clear();
  await initI18n('en');
  resetAutoBackupStore();
  mockRefuses = false;
  db = await createTestDb();
  const { createBackupZip, snapshot } = jest.requireActual('@/db/backup/backup');
  mockContent = await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('choosing a file writes a first backup at once and says that it works', async () => {
  await show('section');
  expect(screen.getByText('Off')).toBeTruthy();
  await press('auto-backup');
  await press('auto-backup-choose');
  expect(await screen.findByText('Saved and checked.')).toBeTruthy();
  expect((await stored()).savedAt).not.toBeNull();
  await press('auto-backup-day');
  expect((await stored()).every).toBe('day');
  await press('auto-backup-stop');
  expect(await AsyncStorage.getItem(SETTING_KEYS.autoBackup)).toBeFalsy();
});

it('says so when the cloud does not let the app write', async () => {
  mockRefuses = true;
  await show('section');
  await press('auto-backup');
  await press('auto-backup-choose');
  expect(await screen.findByTestId('auto-backup-problem')).toBeTruthy();
  expect(screen.queryByText('Saved and checked.')).toBeNull();
});

it('asks before a much smaller archive replaces the file', async () => {
  await AsyncStorage.setItem(
    SETTING_KEYS.autoBackup,
    JSON.stringify({ ...saved, recipes: 40, problem: 'shrunk' }),
  );
  await show('section');
  await press('auto-backup');
  expect(screen.queryByTestId('auto-backup-now')).toBeNull();
  await press('auto-backup-replace');
  expect((await stored()).recipes).toBe(40);
  await press('auto-backup-confirm-replace');
  expect(await screen.findByText('Saved and checked.')).toBeTruthy();
  expect((await stored()).recipes).toBe(0);
});

it('is not offered where the system only hands out a copy of the file', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await show('section');
  expect(screen.queryByTestId('auto-backup')).toBeNull();
});

it('runs a while after the start and tells the user when it failed', async () => {
  await AsyncStorage.setItem(SETTING_KEYS.autoBackup, JSON.stringify(saved));
  mockRefuses = true;
  jest.useFakeTimers();
  await show('watcher');
  expect(screen.queryByText('The automatic backup did not work.')).toBeNull();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(9000);
  });
  expect(screen.getByText('The automatic backup did not work.')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Look'));
  });
  expect(router.push).toHaveBeenCalledWith('/settings/data');
});
