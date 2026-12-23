// What GitHub says about the newest release, and whether it is newer than this app. Pure.
import { z } from 'zod';

import { REPOSITORY_URL } from '@/lib/project';

export type Release = {
  version: string;
  /** Its page, with what is new. */
  page: string;
  /** The file to install; null when a release came without one. */
  apk: { url: string; size: number } | null;
};

const releaseSchema = z.object({
  tag_name: z.string(),
  html_url: z.string(),
  draft: z.boolean().default(false),
  prerelease: z.boolean().default(false),
  assets: z
    .array(
      z.object({
        name: z.string(),
        size: z.number().int().nonnegative(),
        browser_download_url: z.string(),
      }),
    )
    .default([]),
});

/** "v1.2.3" as [1, 2, 3]; null for anything else, such as the old tags of the phases. */
export function parseVersion(text: string): readonly [number, number, number] | null {
  const match = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function isNewer(candidate: string, installed: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(installed);
  if (!a || !b) return false;
  for (const i of [0, 1, 2] as const) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

/**
 * Reads GitHub's answer. Only files of our own releases are ever offered for download: anything
 * else in the answer is ignored.
 */
export function readRelease(json: unknown): Release | null {
  const parsed = releaseSchema.safeParse(json);
  if (!parsed.success) return null;
  const { tag_name, html_url, draft, prerelease, assets } = parsed.data;
  const version = parseVersion(tag_name)?.join('.');
  if (!version || draft || prerelease) return null;
  if (!html_url.startsWith(`${REPOSITORY_URL}/releases/`)) return null;
  const file = assets.find(
    (asset) =>
      asset.name.toLowerCase().endsWith('.apk') &&
      asset.browser_download_url.startsWith(`${REPOSITORY_URL}/releases/download/`),
  );
  return {
    version,
    page: html_url,
    apk: file ? { url: file.browser_download_url, size: file.size } : null,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Once a day is enough. A clock that was set back counts as due. */
export function isCheckDue(checkedAt: number, now: number): boolean {
  return now - checkedAt >= DAY_MS || checkedAt > now;
}

/** "62 MB", the way a phone shows the size of a download. */
export const megabytes = (bytes: number): number => Math.max(1, Math.round(bytes / 1_000_000));
