// The one place that knows whether there is a newer version, shared by the settings, the page
// about the app and the notice after the start (ADR-0031).
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { z } from 'zod';

import { REPOSITORY } from '@/lib/project';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';

import { canInstall, clearDownloads, downloadApk, openInstaller } from './installer';
import { isNewer, readRelease, type Release } from './release';

const LATEST = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
const TIMEOUT_MS = 15_000;

export type Download =
  | { step: 'none' }
  | { step: 'loading'; share: number }
  | { step: 'ready'; uri: string }
  | { step: 'failed' };

export type UpdateState = {
  checking: boolean;
  /** The last check could not reach GitHub. */
  unreachable: boolean;
  /** Time of the last answer; null before the first one. */
  checkedAt: number | null;
  /** The newest release, only when it is newer than this app. */
  release: Release | null;
  download: Download;
};

const START: UpdateState = {
  checking: false,
  unreachable: false,
  checkedAt: null,
  release: null,
  download: { step: 'none' },
};

let state = START;
const listeners = new Set<() => void>();
const set = (change: Partial<UpdateState>) => {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
};

export const installedVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

const known = z.object({
  checkedAt: z.number(),
  release: z
    .object({
      version: z.string(),
      page: z.string(),
      apk: z.object({ url: z.string(), size: z.number() }).nullable(),
    })
    .nullable(),
});

const remember = (checkedAt: number, release: Release | null) =>
  writeSetting(SETTING_KEYS.updateKnown, JSON.stringify({ checkedAt, release }));

/** What the last check found, without asking again. Null when there was none. */
export async function loadKnownUpdate(): Promise<number | null> {
  const stored = await readSetting(SETTING_KEYS.updateKnown);
  let found: z.infer<typeof known> | null = null;
  try {
    found = stored ? known.parse(JSON.parse(stored)) : null;
  } catch {
    // Unreadable: the next check writes it again.
  }
  // After an update the release found before is the one that runs now.
  const release =
    found?.release && isNewer(found.release.version, installedVersion()) ? found.release : null;
  if (!release && state.download.step === 'none') clearDownloads();
  if (state.checkedAt === null) set({ checkedAt: found?.checkedAt ?? null, release });
  return found?.checkedAt ?? null;
}

/** Counts the first start as a check: a fresh installation is up to date and asks nobody yet. */
export async function startCounting(now: number): Promise<void> {
  await remember(now, null);
}

export async function checkForUpdate(now: number = Date.now()): Promise<Release | null> {
  if (state.checking) return state.release;
  set({ checking: true });
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(LATEST, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: stop.signal,
    });
    // No release yet is an answer too.
    if (!response.ok && response.status !== 404) throw new Error(`GitHub ${response.status}`);
    const newest = response.ok ? readRelease(await response.json()) : null;
    const release = newest && isNewer(newest.version, installedVersion()) ? newest : null;
    await remember(now, release);
    set({ checking: false, unreachable: false, checkedAt: now, release });
  } catch {
    set({ checking: false, unreachable: true });
  } finally {
    clearTimeout(timer);
  }
  return state.release;
}

let running: AbortController | null = null;

/** Loads the update and opens the installer; a file that is there already is not loaded again. */
export async function installUpdate(): Promise<void> {
  const { release, download } = state;
  if (!release?.apk || download.step === 'loading' || !canInstall()) return;
  try {
    let uri = download.step === 'ready' ? download.uri : null;
    if (!uri) {
      running = new AbortController();
      set({ download: { step: 'loading', share: 0 } });
      uri = await downloadApk(
        release.apk,
        (share) => {
          // Whole percents only: every call draws the page again.
          const before = state.download.step === 'loading' ? state.download.share : 1;
          if (share - before >= 0.01) set({ download: { step: 'loading', share } });
        },
        running.signal,
      );
      set({ download: { step: 'ready', uri } });
    }
    await openInstaller(uri);
  } catch {
    // Stopped by the user is not a failure.
    set({ download: { step: running?.signal.aborted ? 'none' : 'failed' } });
  } finally {
    running = null;
  }
}

export function cancelDownload(): void {
  running?.abort();
}

export function useUpdate(): UpdateState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

/** For tests: back to the state at the start of the app. */
export function resetUpdates(): void {
  running = null;
  set(START);
}
