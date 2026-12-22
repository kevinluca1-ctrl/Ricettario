import { Platform } from 'react-native';

import { canInstall, downloadApk, IncompleteDownload, openInstaller } from '../installer';

const mockNative = jest.fn();
const mockStart = jest.fn();
const mockDownload = jest.fn();
const mockDelete = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative() }));
jest.mock('expo-file-system', () => {
  class File {
    static downloadFileAsync = (...args: unknown[]) => mockDownload(...args);
    uri: string;
    constructor(...parts: { uri?: string }[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }
    get contentUri() {
      return `content://${this.uri}`;
    }
  }
  class Directory {
    exists = true;
    uri = 'cache/update';
    create = jest.fn();
    delete = () => mockDelete();
  }
  return { File, Directory, Paths: { cache: { uri: 'cache' } } };
});

const system = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = system;
});

it('installs only on Android, and only in a build that has the installer', () => {
  mockNative.mockReturnValue({});
  expect(canInstall()).toBe(true);
  mockNative.mockReturnValue(null);
  expect(canInstall()).toBe(false);
  mockNative.mockReturnValue({});
  Platform.OS = 'ios';
  expect(canInstall()).toBe(false);
});

it('takes a file only when all of it arrived', async () => {
  const shares: number[] = [];
  const signal = new AbortController().signal;
  mockDownload.mockImplementation(async (_url, file, options) => {
    options.onProgress({ bytesWritten: 50, totalBytes: -1 });
    return { uri: file.uri, size: 100 };
  });
  const apk = { url: 'https://github.com/x.apk', size: 100 };
  await expect(downloadApk(apk, (share) => shares.push(share), signal)).resolves.toBe(
    'cache/update/ricettario.apk',
  );
  expect(shares).toEqual([0.5]);
  mockDelete.mockClear();
  await expect(downloadApk({ ...apk, size: 101 }, jest.fn(), signal)).rejects.toBeInstanceOf(
    IncompleteDownload,
  );
  expect(mockDelete).toHaveBeenCalledTimes(2);
});

it("opens Android's installer with the right to read the file", async () => {
  mockNative.mockReturnValue({ startActivity: mockStart });
  await openInstaller('cache/update/ricettario.apk');
  expect(mockStart).toHaveBeenCalledWith('android.intent.action.VIEW', {
    data: 'content://cache/update/ricettario.apk',
    type: 'application/vnd.android.package-archive',
    flags: 1,
  });
});
