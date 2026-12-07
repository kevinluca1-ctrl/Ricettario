/** @jest-environment node */
import * as DocumentPicker from 'expo-document-picker';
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
import { pickBackup, restoreBackup } from '../backupFiles';

const mockRead = jest.fn<Promise<Uint8Array>, [string]>();
/** The phone's file storage: uri -> bytes. */
const mockFiles = new Map<string, Uint8Array>();

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => {
  type MockPart = string | { uri: string };
  const join = (parts: MockPart[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri).replace(/\/+$/, '')).join('/');
  return {
    Paths: { document: 'file:///doc', cache: 'file:///cache' },
    Directory: jest.fn().mockImplementation((...parts: MockPart[]) => ({
      uri: join(parts),
      create: jest.fn(),
    })),
    File: jest.fn().mockImplementation((...parts: MockPart[]) => {
      const uri = join(parts);
      return {
        uri,
        get exists() {
          return mockFiles.has(uri);
        },
        bytes: () => mockRead(uri),
        create: () => mockFiles.set(uri, new Uint8Array()),
        delete: () => mockFiles.delete(uri),
        write: async (bytes: Uint8Array) => {
          mockFiles.set(uri, bytes);
        },
      };
    }),
  };
});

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
  // Phone bug: the picker's copy in the shared cache folder could not be mockRead in Expo Go
  // ("Missing 'READ' permission"), so every restore failed with "Something went wrong".
  it('reads the picked document itself, not a copy in the cache folder', async () => {
    const uri = 'content://com.android.providers.downloads.documents/document/42';
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        { uri, name: 'ricettario-backup.zip', mimeType: 'application/zip', lastModified: 1 },
      ],
    } as DocumentPicker.DocumentPickerResult);
    mockRead.mockResolvedValue(await backupZip());

    const opened = await pickBackup();

    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith(
      expect.objectContaining({ copyToCacheDirectory: false }),
    );
    expect(mockRead).toHaveBeenCalledWith(uri);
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
  beforeEach(() => mockFiles.clear());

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

    expect(mockFiles.get('file:///doc/photos/caprese.jpg')).toEqual(jpeg);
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
    mockFiles.set('file:///doc/photos/caprese.jpg', onPhone);
    const backup = await openBackupZip(
      await createBackupZip(
        snapshot(db),
        new Map([['caprese.jpg', new TextEncoder().encode('jpeg:in-backup')]]),
        { appVersion: '1' },
      ),
    );

    await restoreBackup(db, backup);

    expect(mockFiles.get('file:///doc/photos/caprese.jpg')).toBe(onPhone);
  });
});
