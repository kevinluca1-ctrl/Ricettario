/** @jest-environment node */
import * as DocumentPicker from 'expo-document-picker';
import JSZip from 'jszip';

import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, SCHEMA_VERSION } from '@/db/backup/backup';
import { pickBackup } from '../backupFiles';

const mockRead = jest.fn<Promise<Uint8Array>, [string]>();

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///doc/', cache: 'file:///cache/' },
  Directory: jest.fn(),
  File: jest.fn().mockImplementation((uri: string) => ({ bytes: () => mockRead(uri) })),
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
