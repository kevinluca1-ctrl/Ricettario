import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import {
  backupImageName,
  createBackupZip,
  openBackupZip,
  orphanedPhotos,
  photoFilesToBackup,
  restoreSnapshot,
  snapshot,
  withoutPhotos,
  type OpenedBackup,
} from '@/db/backup/backup';
import type { AppDb } from '@/db/types';
import { photoFilesChanged } from '@/features/photos/photoFilesRevision';
import { readPersonalSettings, writePersonalSettings } from '@/features/preferences/personal';
import { deletePhotoFiles, resolvePhotoUri } from '@/lib/photoFiles';
import { PHOTO_DIR } from '@/lib/photoSize';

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

/** The whole archive as ZIP. Photos whose file is gone are left out and counted in `missing`. */
export async function buildBackup(
  db: AppDb,
): Promise<{ zip: Uint8Array; recipes: number; photos: number; missing: number }> {
  const images = new Map<string, Uint8Array>();
  const missing = new Set<string>();
  for (const { stored, name } of photoFilesToBackup(db)) {
    const file = new File(resolvePhotoUri(stored));
    if (file.exists) images.set(name, await file.bytes());
    else missing.add(name);
  }
  const settings = await readPersonalSettings();
  const data = { ...withoutPhotos(snapshot(db), missing), settings };
  const zip = await createBackupZip(data, images, { appVersion: appVersion() });
  return {
    zip,
    recipes: data.tables.recipes?.length ?? 0,
    photos: images.size,
    missing: missing.size,
  };
}

/**
 * Writes a backup ZIP to the cache folder and opens the share sheet, so it can
 * be saved to Files, Google Drive, sent by mail, etc.
 */
export function exportBackup(
  db: AppDb,
  fileName: string = backupFileName(new Date()),
): Promise<{ recipes: number; photos: number; missing: number }> {
  return exclusive(async () => {
    const { zip, ...counts } = await buildBackup(db);
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    target.create();
    await target.write(zip);
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/zip',
      UTI: 'public.zip-archive',
    });
    return counts;
  });
}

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
  const bytes = await new File(result.assets[0].uri).bytes();
  return openBackupZip(bytes);
}

/**
 * Restores a checked backup: photo files first, then the database in one
 * transaction. If the database step fails, the newly written files are removed
 * again and the archive stays as it was.
 */
export function restoreBackup(db: AppDb, backup: OpenedBackup): Promise<void> {
  return exclusive(() => restoreFiles(db, backup));
}

async function restoreFiles(db: AppDb, backup: OpenedBackup): Promise<void> {
  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });

  const written: string[] = [];
  try {
    for (const [name, bytes] of backup.images) {
      const safe = backupImageName(name);
      const file = new File(directory, safe);
      // Photos are named by UUID: a file with this name is the same picture. Check the
      // file itself, not the database: a row can outlive its file (Expo Go storage moves).
      if (file.exists) continue;
      file.create();
      await file.write(bytes);
      written.push(`${PHOTO_DIR}/${safe}`);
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
