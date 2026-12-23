/** @jest-environment node */
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import JSZip from 'jszip';

import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  createBackupZip,
  openBackupZip,
  SCHEMA_VERSION,
  snapshot,
} from '@/db/backup/backup';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe, listRecipes } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import * as photoFilesRevision from '@/features/photos/photoFilesRevision';
import { exportBackup, forgetPicked, pickBackup, restoreBackup } from '../backupFiles';
import { memoryFiles, type MemoryFiles } from '../testing/memoryFiles';

const mockPhone: MemoryFiles = memoryFiles();
const { files, state } = mockPhone;

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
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

async function backupZip(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    'manifest.json',
    JSON.stringify({
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      schemaVersion: SCHEMA_VERSION,
      appVersion: '1.0.0',
      createdAt: 1,
      counts: { recipes: 0, photos: 0 },
    }),
  );
  zip.file('data.json', JSON.stringify({ tables: {} }));
  return zip.generateAsync({ type: 'uint8array' });
}

describe('pickBackup', () => {
  // Phone bug: the picker's copy in the shared cache folder could not be read in Expo Go
  // ("Missing 'READ' permission"), so every restore failed with "Something went wrong".
  it('reads the picked document itself, not a copy in the cache folder', async () => {
    const uri = 'content://com.android.providers.downloads.documents/document/42';
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        { uri, name: 'ricettario-backup.zip', mimeType: 'application/zip', lastModified: 1 },
      ],
    } as DocumentPicker.DocumentPickerResult);
    files.set(uri, await backupZip());

    const opened = await pickBackup();

    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith(
      expect.objectContaining({ copyToCacheDirectory: false }),
    );
    expect(opened?.manifest.appVersion).toBe('1.0.0');
  });

  it('returns null when the picker is cancelled', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: true,
      assets: null,
    } as DocumentPicker.DocumentPickerResult);
    await expect(pickBackup()).resolves.toBeNull();
  });
});

describe('restoreBackup', () => {
  beforeEach(() => files.clear());

  it('brings a whole archive to another phone, one photo at a time', async () => {
    const db = await createTestDb();
    runSeed(db);
    const recipe = createRecipe(db, { title: 'Caprese' });
    const photos = Array.from({ length: 40 }, (_, i) => `photos/p${i}.jpg`);
    addRecipePhotos(
      db,
      recipe,
      photos.map((path) => ({ path, width: 4, height: 3 })),
    );
    // The last one is lost: it is left out, the rest is saved.
    photos.slice(0, -1).forEach((path, i) => {
      files.set(`file:///doc/${path}`, new Uint8Array(20_000).fill(i));
    });
    state.largestWrite = 0;
    const steps: number[] = [];
    const counts = await exportBackup(db, {
      fileName: 'mine.zip',
      onProgress: (done, total) => {
        expect(total).toBe(39);
        steps.push(done);
      },
    });
    expect(counts).toEqual({ recipes: 1, photos: 39, missing: 1 });
    expect(steps).toEqual(Array.from({ length: 39 }, (_, i) => i + 1));
    // Never more than one photo in one piece.
    expect(state.largestWrite).toBe(20_000);

    const [shared] = [...files.keys()].filter((uri) => uri.startsWith('file:///cache/'));
    expect(shared).toBe('file:///cache/backup-shared/mine.zip');
    expect(jest.mocked(Sharing.shareAsync)).toHaveBeenCalledWith(shared, expect.anything());
    const uri = 'content://downloads/1';
    const zip = files.get(shared!)!;
    files.clear();
    files.set(uri, zip);
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri }],
    } as DocumentPicker.DocumentPickerResult);

    for (const noCopy of [false, true]) {
      state.noCopy = noCopy;
      const fresh = await createTestDb();
      runSeed(fresh);
      const backup = await pickBackup();
      await restoreBackup(fresh, backup!);
      forgetPicked();
      expect(listRecipes(fresh).map((row) => row.title)).toEqual(['Caprese']);
      expect(files.get('file:///doc/photos/p7.jpg')).toEqual(new Uint8Array(20_000).fill(7));
      // Nothing is left in the cache.
      expect([...files.keys()].filter((name) => name.startsWith('file:///cache/'))).toEqual([]);
    }
    state.noCopy = false;
  });

  it('changes nothing when a photo in the backup cannot be read', async () => {
    const db = await createTestDb();
    runSeed(db);
    const recipe = createRecipe(db, { title: 'Caprese' });
    addRecipePhotos(db, recipe, [
      { path: 'photos/a.jpg', width: 4, height: 3 },
      { path: 'photos/b.jpg', width: 4, height: 3 },
    ]);
    const photo = new Uint8Array(500).fill(1);
    const zip = await createBackupZip(
      snapshot(db),
      new Map([
        ['a.jpg', photo],
        ['b.jpg', photo],
      ]),
      { appVersion: '1' },
    );
    // The header in front of the second photo is broken.
    const text = Buffer.from(zip).toString('latin1');
    zip[text.indexOf('images/b.jpg') - 30] = 0;
    const other = await createTestDb();
    runSeed(other);
    createRecipe(other, { title: 'Stays' });

    await expect(restoreBackup(other, await openBackupZip(zip))).rejects.toMatchObject({
      reason: 'damaged',
    });
    expect(listRecipes(other).map((row) => row.title)).toEqual(['Stays']);
    expect([...files.keys()]).toEqual([]);
  });

  // Phone bug: the photo rows were still in the database but their files were gone
  // (Expo Go had moved the app to another storage folder). The restore skipped every
  // photo whose name was already in use, so it reported 7 photos and wrote none.
  it('writes a photo file that is listed in the database but missing on the phone', async () => {
    const db = await createTestDb();
    runSeed(db);
    const recipe = createRecipe(db, { title: 'Caprese' });
    addRecipePhotos(db, recipe, [{ path: 'photos/caprese.jpg', width: 4, height: 3 }]);
    const jpeg = new TextEncoder().encode('jpeg:caprese');
    const backup = await openBackupZip(
      await createBackupZip(snapshot(db), new Map([['caprese.jpg', jpeg]]), { appVersion: '1' }),
    );

    const changed = jest.spyOn(photoFilesRevision, 'photoFilesChanged');
    await restoreBackup(db, backup);

    expect(files.get('file:///doc/photos/caprese.jpg')).toEqual(jpeg);
    // Open screens (the recipe list) load their images again.
    expect(changed).toHaveBeenCalled();
    expect(listRecipes(db).map((row) => row.title)).toEqual(['Caprese']);
  });

  it('keeps a photo file that is already on the phone', async () => {
    const db = await createTestDb();
    runSeed(db);
    const recipe = createRecipe(db, { title: 'Caprese' });
    addRecipePhotos(db, recipe, [{ path: 'photos/caprese.jpg', width: 4, height: 3 }]);
    const onPhone = new TextEncoder().encode('jpeg:on-phone');
    files.set('file:///doc/photos/caprese.jpg', onPhone);
    const backup = await openBackupZip(
      await createBackupZip(
        snapshot(db),
        new Map([['caprese.jpg', new TextEncoder().encode('jpeg:in-backup')]]),
        { appVersion: '1' },
      ),
    );

    await restoreBackup(db, backup);

    expect(files.get('file:///doc/photos/caprese.jpg')).toBe(onPhone);
  });
});
