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

const URI = 'content://drive/document/1';
/** The cloud's documents. A write without truncating keeps the end of a longer older file. */
const mockDocs = new Map<string, Uint8Array>();
const mockCloud = { refuses: false, loses: false, writes: 0 };
let mockPicked: string | null = URI;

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
jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(mockUri: string) {
      this.uri = mockUri;
    }
    static pickFileAsync = async () =>
      mockPicked
        ? { canceled: false, result: new MockFile(mockPicked) }
        : { canceled: true, result: null };
    get exists() {
      return mockDocs.has(this.uri);
    }
    async bytes() {
      const bytes = mockDocs.get(this.uri);
      if (!bytes) throw new Error('gone');
      return bytes;
    }
    open(mode: string) {
      if (mockCloud.refuses) throw new Error('no permission');
      const old = mockDocs.get(this.uri) ?? new Uint8Array();
      let content = mode === 'wt' ? new Uint8Array() : old;
      let at = 0;
      mockCloud.writes += 1;
      return {
        writeBytes: async (bytes: Uint8Array) => {
          const next = new Uint8Array(Math.max(content.length, at + bytes.length));
          next.set(content);
          next.set(bytes, at);
          at += bytes.length;
          content = next;
          if (!mockCloud.loses) mockDocs.set(this.uri, content);
        },
        close: () => undefined,
      };
    }
  }
  return {
    File: MockFile,
    FileMode: { Truncate: 'wt', WriteOnly: 'w' },
    Directory: jest.fn(),
    Paths: { document: 'file:///doc', cache: 'file:///cache' },
  };
});

const DAY = 24 * 60 * 60 * 1000;
const START = 1_800_000_000_000;
const at = (days: number) => ({ now: () => START + days * DAY, waitMs: 0 });

let db: AppDb;
const addRecipe = (title: string) => createRecipe(db, { title, ingredients: [], steps: [] });
const inFile = async () =>
  (await openBackupZip(mockDocs.get(URI)!)).data.tables.recipes!.map((row) => row.title).sort();

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.clear();
  resetAutoBackupStore();
  mockDocs.clear();
  Object.assign(mockCloud, { refuses: false, loses: false, writes: 0 });
  mockPicked = URI;
  db = await createTestDb();
  runSeed(db);
  addRecipe('Carbonara');
  mockDocs.set(URI, await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' }));
});

it('does nothing until a file was chosen', async () => {
  expect(await runAutoBackup(db, at(0))).toBe('off');
  mockPicked = null;
  expect(await chooseAutoBackupFile()).toBe(false);
  expect(await runAutoBackup(db, at(0))).toBe('off');
  expect(mockCloud.writes).toBe(0);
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
  expect(mockCloud.writes).toBe(1);
  expect(await runAutoBackup(db, { ...at(1), force: true })).toBe('saved');
  mockDocs.delete(URI);
  expect(await runAutoBackup(db, at(2))).toBe('saved');
});

it('leaves nothing of a longer older file behind', async () => {
  await chooseAutoBackupFile();
  const old = mockDocs.get(URI)!;
  const longer = new Uint8Array(old.length * 3).fill(7);
  mockDocs.set(URI, longer);
  expect(await runAutoBackup(db, at(0))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara']);
});

it('refuses a file that is no backup, so nothing else is ever overwritten', async () => {
  mockDocs.set(URI, new TextEncoder().encode('tax return'));
  await expect(chooseAutoBackupFile()).rejects.toMatchObject({ reason: 'notABackup' });
  expect(await runAutoBackup(db, { ...at(0), force: true })).toBe('off');
});

it('does not replace a full backup by an almost empty app until the user says so', async () => {
  for (const title of ['A', 'B', 'C']) addRecipe(title);
  mockDocs.set(URI, await createBackupZip(snapshot(db), new Map(), { appVersion: '1.0.0' }));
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
  mockCloud.refuses = true;
  expect(await runAutoBackup(db, at(0))).toBe('unreachable');
  mockCloud.refuses = false;
  mockCloud.loses = true;
  addRecipe('Lost');
  expect(await runAutoBackup(db, at(1))).toBe('unreachable');
  mockCloud.loses = false;
  expect(await runAutoBackup(db, at(2))).toBe('saved');
  expect(await inFile()).toEqual(['Carbonara', 'Lost']);
});

it('stops when switched off and leaves the file alone', async () => {
  await chooseAutoBackupFile();
  await stopAutoBackup();
  resetAutoBackupStore();
  expect(await runAutoBackup(db, { ...at(9), force: true })).toBe('off');
  expect(mockDocs.has(URI)).toBe(true);
  expect(await AsyncStorage.getItem(SETTING_KEYS.autoBackup)).toBeFalsy();
});
