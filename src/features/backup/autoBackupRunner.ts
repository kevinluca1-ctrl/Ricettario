// Keeps one backup file of the user's choice up to date (docs/adr/0014). The file can lie in
// Google Drive, OneDrive, Nextcloud or on the phone: Android hands out access to that one
// document, and the app of the cloud uploads it. No account or key of ours is involved.
import * as Crypto from 'expo-crypto';
import { File, FileMode } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { openBackup, snapshot } from '@/db/backup/backup';
import type { AppDb } from '@/db/types';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';
import {
  isDue,
  looksShrunk,
  parseAutoBackup,
  type AutoBackupState,
  type BackupInterval,
} from './autoBackup';
import {
  buildBackup,
  emptyFile,
  exclusive,
  fileSource,
  localCopy,
  clearFolder,
} from './backupFiles';

/** Other systems hand the app a copy of the picked file, so the original would never change. */
export const canBackUpAutomatically = (): boolean => Platform.OS === 'android';

export const AUTO_BACKUP_FILE = 'ricettario-auto-backup.zip';

type Store = { loaded: boolean; state: AutoBackupState | null; running: boolean };

let store: Store = { loaded: false, state: null, running: false };
const listeners = new Set<() => void>();

function publish(next: Partial<Store>): void {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
}

async function load(): Promise<AutoBackupState | null> {
  if (!store.loaded) {
    const state = parseAutoBackup(await readSetting(SETTING_KEYS.autoBackup));
    // A choice made while reading wins.
    if (!store.loaded) publish({ loaded: true, state });
  }
  return store.state;
}

async function save(state: AutoBackupState | null): Promise<void> {
  publish({ loaded: true, state });
  await writeSetting(SETTING_KEYS.autoBackup, state ? JSON.stringify(state) : '');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void load();
  return () => listeners.delete(listener);
}

export function useAutoBackupState(): Store {
  return useSyncExternalStore(subscribe, () => store);
}

/** For tests: forget what was loaded. */
export function resetAutoBackupStore(): void {
  store = { loaded: false, state: null, running: false };
}

const CHUNK = 1024 * 1024;
const TAIL = 64 * 1024;

/**
 * Replaces the content of the document with that of the file. "Truncate" matters: the plain write
 * mode may leave the end of a longer older file behind, and that end is where a ZIP keeps its
 * directory.
 */
async function overwrite(uri: string, file: File): Promise<void> {
  const from = fileSource(file);
  const handle = new File(uri).open(FileMode.Truncate);
  try {
    for (let at = 0; at < from.size; at += CHUNK) {
      await handle.writeBytes(await from.read(at, Math.min(CHUNK, from.size - at)));
    }
  } finally {
    handle.close();
  }
}

/** Length and directory (it holds a checksum of every entry) as written. */
async function holds(uri: string, file: File): Promise<boolean> {
  const written = fileSource(await localCopy(new File(uri), 'backup-check'));
  const wanted = fileSource(file);
  if (written.size !== wanted.size) return false;
  const length = Math.min(TAIL, wanted.size);
  const a = await written.read(written.size - length, length);
  const b = await wanted.read(wanted.size - length, length);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A cloud app may need a moment before it shows the new content. */
async function verified(uri: string, file: File, waitMs: number): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await pause(waitMs);
    if (await holds(uri, file)) return true;
  }
  return false;
}

export type RunResult = 'saved' | 'unchanged' | 'off' | 'notDue' | 'unreachable' | 'shrunk';

type RunOptions = {
  /** Asked for by the user: run now, also when nothing changed. */
  force?: boolean;
  /** The user confirmed that the smaller archive may replace the file. */
  allowShrink?: boolean;
  now?: () => number;
  waitMs?: number;
};

async function run(db: AppDb, options: RunOptions): Promise<RunResult> {
  const { force = false, allowShrink = false, now = Date.now, waitMs = 2000 } = options;
  const state = await load();
  if (!state) return 'off';
  if (!force && !isDue(state, now())) return 'notDue';
  publish({ running: true });
  // The user may switch it off or choose another file meanwhile: then the result is dropped.
  const finish = async (result: RunResult, change: Partial<AutoBackupState>) => {
    if (store.state?.uri === state.uri) {
      await save({ ...store.state, checkedAt: now(), ...change });
    }
    return result;
  };
  try {
    const data = snapshot(db);
    if (!allowShrink && looksShrunk(state.recipes, data.tables.recipes?.length ?? 0)) {
      return await finish('shrunk', { problem: 'shrunk' });
    }
    const fingerprint = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      JSON.stringify(data),
    );
    const same = fingerprint === state.fingerprint && state.problem === null;
    if (!force && same && new File(state.uri).exists) {
      return await finish('unchanged', {});
    }
    // Finished on the phone first: the file in the cloud is only open while it is copied.
    const file = emptyFile('backup-auto', 'backup.zip');
    const backup = await buildBackup(db, file);
    await overwrite(state.uri, file);
    if (!(await verified(state.uri, file, waitMs))) {
      throw new Error('The file does not hold what was written');
    }
    return await finish('saved', {
      savedAt: now(),
      fingerprint,
      recipes: backup.recipes,
      problem: null,
    });
  } catch (error) {
    console.warn('Automatic backup failed', error);
    // Without a fingerprint the next run writes again: the file may be half written.
    return finish('unreachable', { problem: 'unreachable', fingerprint: null });
  } finally {
    clearFolder('backup-auto');
    clearFolder('backup-check');
    publish({ running: false });
  }
}

export function runAutoBackup(db: AppDb, options: RunOptions = {}): Promise<RunResult> {
  return exclusive(() => run(db, options));
}

/**
 * Lets the user choose the file to keep up to date. Only a Ricettario backup is accepted, so
 * no other document can be overwritten. False when the picker was closed.
 */
export async function chooseAutoBackupFile(): Promise<boolean> {
  const picked = await File.pickFileAsync({
    mimeTypes: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
  });
  if (picked.canceled) return false;
  const copy = await localCopy(picked.result, 'backup-check');
  const { manifest } = await openBackup(fileSource(copy)).finally(() =>
    clearFolder('backup-check'),
  );
  const before = await load();
  await save({
    uri: picked.result.uri,
    every: before?.every ?? 'week',
    savedAt: null,
    checkedAt: null,
    fingerprint: null,
    recipes: manifest.counts.recipes,
    problem: null,
  });
  return true;
}

export async function setAutoBackupInterval(every: BackupInterval): Promise<void> {
  const state = await load();
  if (state) await save({ ...state, every });
}

/** Stops the backups. The file stays where it is. */
export function stopAutoBackup(): Promise<void> {
  return save(null);
}
