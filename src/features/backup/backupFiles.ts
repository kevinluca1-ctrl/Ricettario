import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import {
  backupImageName,
  openBackup,
  orphanedPhotos,
  photoFilesToBackup,
  readBackupFile,
  restoreSnapshot,
  snapshot,
  withoutPhotos,
  writeBackup,
  type BackupPhoto,
  type OpenedBackup,
} from '@/db/backup/backup';
import type { AppDb } from '@/db/types';
import { photoFilesChanged } from '@/features/photos/photoFilesRevision';
import { readPersonalSettings, writePersonalSettings } from '@/features/preferences/personal';
import { deletePhotoFiles, resolvePhotoUri } from '@/lib/photoFiles';
import { PHOTO_DIR } from '@/lib/photoSize';
import type { ZipSource } from '@/lib/zip';

function appVersion(): string {
  return Constants.expoConfig?.version ?? 'unknown';
}

function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `ricettario-backup_${stamp}.zip`;
}

let queue: Promise<unknown> = Promise.resolve();

/** Backup and restore never overlap: a backup taken during a restore would mix two archives. */
export function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

export type Progress = (done: number, total: number) => void;

/** A new file in a folder of its own in the cache. What was in that folder goes. */
export function emptyFile(folder: string, name: string): File {
  const directory = new Directory(Paths.cache, folder);
  if (directory.exists) directory.delete();
  directory.create({ intermediates: true, idempotent: true });
  return new File(directory, name);
}

export function clearFolder(folder: string): void {
  const directory = new Directory(Paths.cache, folder);
  if (directory.exists) directory.delete();
}

/** Reads a file of the phone in parts. */
export const fileSource = (file: File): ZipSource => ({
  size: file.size,
  read: async (at, length) => {
    const handle = file.open(FileMode.ReadOnly);
    try {
      handle.offset = at;
      return await handle.readBytes(length);
    } finally {
      handle.close();
    }
  },
});

/**
 * A copy of a document of another app (Downloads, a cloud) that can be read in parts. The system
 * copies it without bringing it into memory; a provider that cannot do that is read as a whole.
 */
export async function localCopy(document: File, folder: string): Promise<File> {
  const copy = emptyFile(folder, 'copy.zip');
  try {
    await document.copy(copy);
  } catch {
    const bytes = await document.bytes();
    if (!copy.exists) copy.create();
    await copy.write(bytes);
  }
  return copy;
}

/**
 * Writes the whole archive into `target`, one photo after the other: hundreds of them do not fit
 * into memory. Photos whose file is gone are left out and counted in `missing`.
 */
export async function buildBackup(
  db: AppDb,
  target: File,
  onProgress?: Progress,
): Promise<{ recipes: number; photos: number; missing: number }> {
  const photos = new Map<string, BackupPhoto>();
  const missing = new Set<string>();
  for (const { stored, name } of photoFilesToBackup(db)) {
    const file = new File(resolvePhotoUri(stored));
    if (file.exists) photos.set(name, { name, read: () => file.bytes() });
    else missing.add(name);
  }
  const settings = await readPersonalSettings();
  const data = { ...withoutPhotos(snapshot(db), missing), settings };
  if (!target.exists) target.create();
  const handle = target.open(FileMode.Truncate);
  try {
    await writeBackup((bytes) => handle.writeBytes(bytes), data, [...photos.values()], {
      appVersion: appVersion(),
      onPhoto: (done) => onProgress?.(done, photos.size),
    });
  } finally {
    handle.close();
  }
  return {
    recipes: data.tables.recipes?.length ?? 0,
    photos: photos.size,
    missing: missing.size,
  };
}

/**
 * Writes a backup ZIP to the cache folder and opens the share sheet, so it can
 * be saved to Files, Google Drive, sent by mail, etc.
 */
export function exportBackup(
  db: AppDb,
  options: { fileName?: string; onProgress?: Progress } = {},
): Promise<{ recipes: number; photos: number; missing: number }> {
  const { fileName = backupFileName(new Date()), onProgress } = options;
  return exclusive(async () => {
    // It stays there until the next one: the app it is shared with may still be reading.
    const target = emptyFile('backup-shared', fileName);
    const counts = await buildBackup(db, target, onProgress);
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/zip',
      UTI: 'public.zip-archive',
    });
    return counts;
  });
}

const PICKED = 'backup-picked';

/**
 * Lets the user pick a backup file and checks it. Null if the picker was cancelled.
 * Reads the picked document itself: the picker's copy lands in a cache folder that
 * Expo Go does not let the project read.
 */
export async function pickBackup(): Promise<OpenedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
    copyToCacheDirectory: false,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  return openBackup(fileSource(await localCopy(new File(result.assets[0].uri), PICKED)));
}

/** The copy of the picked file goes once it is restored or the user decided against it. */
export const forgetPicked = (): void => clearFolder(PICKED);

/**
 * Restores a checked backup: photo files first, then the database in one
 * transaction. If the database step fails, the newly written files are removed
 * again and the archive stays as it was.
 */
export function restoreBackup(
  db: AppDb,
  backup: OpenedBackup,
  onProgress?: Progress,
): Promise<void> {
  return exclusive(() => restoreFiles(db, backup, onProgress));
}

async function restoreFiles(db: AppDb, backup: OpenedBackup, onProgress?: Progress): Promise<void> {
  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });

  const written: string[] = [];
  let done = 0;
  try {
    for (const [name, image] of backup.images) {
      done += 1;
      onProgress?.(done, backup.images.size);
      const safe = backupImageName(name);
      const file = new File(directory, safe);
      // Photos are named by UUID: a file with this name is the same picture. Check the
      // file itself, not the database: a row can outlive its file (Expo Go storage moves).
      if (file.exists) continue;
      const bytes = await readBackupFile(image);
      file.create();
      // Noted before it is filled, so half a file is cleaned up too.
      written.push(`${PHOTO_DIR}/${safe}`);
      await file.write(bytes);
    }
    const { previousPhotos } = restoreSnapshot(db, backup.data);
    deletePhotoFiles(orphanedPhotos(previousPhotos, backup.data));
  } catch (error) {
    deletePhotoFiles(written);
    throw error;
  }
  await writePersonalSettings(backup.data.settings);
  // Open screens may still show the files as missing: let them load again.
  photoFilesChanged();
}
