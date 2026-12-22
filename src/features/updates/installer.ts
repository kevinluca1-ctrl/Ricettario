// Downloads a release and hands it to Android's installer. Android itself refuses a file that is
// not signed with the key of the installed app, so a wrong file can never replace it.
import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const APK_TYPE = 'application/vnd.android.package-archive';
const VIEW = 'android.intent.action.VIEW';
const GRANT_READ = 1;

/** The part of expo-intent-launcher that is used. Its own import fails where it is not built in. */
type Launcher = {
  startActivity: (
    action: string,
    params: { data: string; type: string; flags: number },
  ) => Promise<unknown>;
};
const launcher = () => requireOptionalNativeModule<Launcher>('ExpoIntentLauncher');

/** False on the web, on iOS, and in a build made before the installer was added. */
export function canInstall(): boolean {
  return Platform.OS === 'android' && launcher() !== null;
}

const folder = () => new Directory(Paths.cache, 'update');

/** Removes what an earlier update left behind. */
export function clearDownloads(): void {
  if (Platform.OS !== 'android') return;
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch {
    // The system clears the cache itself when it needs the room.
  }
}

export class IncompleteDownload extends Error {}

/** Loads the file; `onShare` gets the finished part from 0 to 1. */
export async function downloadApk(
  apk: { url: string; size: number },
  onShare: (share: number) => void,
  signal: AbortSignal,
): Promise<string> {
  clearDownloads();
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const file = await File.downloadFileAsync(apk.url, new File(dir, 'ricettario.apk'), {
    idempotent: true,
    signal,
    onProgress: ({ bytesWritten }) => onShare(Math.min(1, bytesWritten / Math.max(1, apk.size))),
  });
  if (file.size !== apk.size) {
    clearDownloads();
    throw new IncompleteDownload();
  }
  return file.uri;
}

/** Opens the installer. The first time Android asks whether this app may install updates. */
export async function openInstaller(uri: string): Promise<void> {
  const android = launcher();
  if (!android) throw new Error('This build cannot install updates');
  await android.startActivity(VIEW, {
    data: new File(uri).contentUri,
    type: APK_TYPE,
    flags: GRANT_READ,
  });
}
