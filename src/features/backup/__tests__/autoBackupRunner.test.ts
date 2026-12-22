/** @jest-environment node */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createBackupZip, openBackupZip, snapshot } from '@/db/backup/backup';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { SETTING_KEYS } from '@/lib/storage';
import {
  chooseAutoBackupFile,
  resetAutoBackupStore,
  runAutoBackup,
  setAutoBackupInterval,
  stopAutoBackup,
} from '../autoBackupRunner';
import { memoryFiles, type MemoryFiles } from '../testing/memoryFiles';

const URI = 'content://drive/document/1';
const mockPhone: MemoryFiles = memoryFiles();
const { files, state } = mockPhone;
const writes = () => state.opened.get(URI) ?? 0;

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));
jest.mock('expo-file-system', () => ({
  get File() {
    return mockPhone.module.File;
  },
  get Directory() {
    return mockPhone.module.Directory;
  },
  get FileMode() {
    return mockPhone.module.FileMode;
  },
  get Paths() {
    return mockPhone.module.Paths;
  },
}));

const DAY = 24 * 60 * 60 * 1000;
const START = 1_800_000_000_000;
const at = (days: number) => ({ now: () => START + days * DAY, waitMs: 0 });

let db: AppDb;
const addRecipe = (title: string) => createRecipe(db, { title, ingredients: [], steps: [] });
const inFile = async () =>
  (await openBackupZip(files.get(URI)!)).data.tables.recipes!.map((row) => row.title).sort();

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.clear();
  resetAutoBackupStore();
  files.clear();
  Object.assign(state, { refuses: false, loses: false });
  state.opened.clear();
  state.picked = URI;
  db = await createTestDb();
  runSeed(db);
  addRecipe('Carbonara');
  files.set(URI, await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' }));
});

it('does nothing until a file was chosen', async () => {
  expect(await runAutoBackup(db, at(0))).toBe('off');
  state.picked = null;
  expect(await chooseAutoBackupFile()).toBe(false);
  expect(await runAutoBackup(db, at(0))).toBe('off');
  expect(writes()).toBe(0);
});

it('keeps the chosen file up to date, also after the app was closed', async () => {
  expect(await chooseAutoBackupFile()).toBe(true);
  addRecipe('Culurgiones');
  expect(await runAutoBackup(db, at(0))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara', 'Culurgiones']);

  resetAutoBackupStore();
  addRecipe('Lasagne');
  expect(await runAutoBackup(db, at(6))).toBe('notDue');
  expect(await runAutoBackup(db, at(7))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara', 'Culurgiones', 'Lasagne']);
});

it('does not upload the same archive again, unless the file is gone or the user asks', async () => {
  await chooseAutoBackupFile();
  await setAutoBackupInterval('day');
  await runAutoBackup(db, at(0));
  expect(await runAutoBackup(db, at(1))).toBe('unchanged');
  expect(writes()).toBe(1);
  expect(await runAutoBackup(db, { ...at(1), force: true })).toBe('saved');
  files.delete(URI);
  expect(await runAutoBackup(db, at(2))).toBe('saved');
});

it('leaves nothing of a longer older file behind', async () => {
  await chooseAutoBackupFile();
  const old = files.get(URI)!;
  const longer = new Uint8Array(old.length * 3).fill(7);
  files.set(URI, longer);
  expect(await runAutoBackup(db, at(0))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara']);
});

it('refuses a file that is no backup, so nothing else is ever overwritten', async () => {
  files.set(URI, new TextEncoder().encode('tax return'));
  await expect(chooseAutoBackupFile()).rejects.toMatchObject({ reason: 'notABackup' });
  expect(await runAutoBackup(db, { ...at(0), force: true })).toBe('off');
});

it('does not replace a full backup by an almost empty app until the user says so', async () => {
  for (const title of ['A', 'B', 'C']) addRecipe(title);
  files.set(URI, await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' }));
  db = await createTestDb();
  runSeed(db);
  addRecipe('New');
  await chooseAutoBackupFile();
  expect(await runAutoBackup(db, { ...at(0), force: true })).toBe('shrunk');
  expect(await inFile()).toHaveLength(4);
  expect(await runAutoBackup(db, { ...at(0), force: true, allowShrink: true })).toBe('saved');
  expect(await inFile()).toEqual(['New']);
});

it('reports a file it may not write, and one that did not take the content', async () => {
  await chooseAutoBackupFile();
  state.refuses = true;
  expect(await runAutoBackup(db, at(0))).toBe('unreachable');
  state.refuses = false;
  state.loses = true;
  addRecipe('Lost');
  expect(await runAutoBackup(db, at(1))).toBe('unreachable');
  state.loses = false;
  expect(await runAutoBackup(db, at(2))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara', 'Lost']);
});

it('stops when switched off and leaves the file alone', async () => {
  await chooseAutoBackupFile();
  await stopAutoBackup();
  resetAutoBackupStore();
  expect(await runAutoBackup(db, { ...at(9), force: true })).toBe('off');
  expect(files.has(URI)).toBe(true);
  expect(await AsyncStorage.getItem(SETTING_KEYS.autoBackup)).toBeFalsy();
});
