// What became of feedback: read from the public project page, without an account.
import { z } from 'zod';

import type { Progress } from '@/db/repositories/feedback';
import { parseVersion } from '@/features/updates/release';
import { REPOSITORY } from '@/lib/project';

const issueSchema = z.object({
  state: z.enum(['open', 'closed']),
  state_reason: z.string().nullish(),
  closed_at: z.string().nullish(),
});
const releasesSchema = z.array(
  z.object({
    tag_name: z.string(),
    published_at: z.string().nullish(),
    draft: z.boolean().default(false),
    prerelease: z.boolean().default(false),
  }),
);

/** The first version that came out after the issue was closed has it. Null without an answer. */
export function progressOf(issue: unknown, releases: unknown): Progress | null {
  const parsed = issueSchema.safeParse(issue);
  if (!parsed.success) return null;
  const { state, state_reason, closed_at } = parsed.data;
  if (state === 'open') return { status: 'sent', version: null };
  if (state_reason && state_reason !== 'completed') return { status: 'declined', version: null };
  const closedAt = Date.parse(closed_at ?? '');
  const after = (releasesSchema.safeParse(releases).data ?? [])
    .filter(({ draft, prerelease }) => !draft && !prerelease)
    .map(({ tag_name, published_at }) => ({
      version: parseVersion(tag_name)?.join('.') ?? null,
      at: Date.parse(published_at ?? ''),
    }))
    .filter(({ version, at }) => version !== null && at >= closedAt)
    .sort((a, b) => a.at - b.at);
  return { status: 'done', version: after[0]?.version ?? null };
}

const TIMEOUT_MS = 15_000;

async function ask(path: string): Promise<unknown> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}${path}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: stop.signal,
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** The state of these issues; throws without a connection. */
export async function lookUpProgress(issues: readonly number[]): Promise<Map<number, Progress>> {
  const releases = await ask('/releases?per_page=30');
  const found = new Map<number, Progress>();
  for (const number of new Set(issues)) {
    // One that was deleted must not keep the others from being looked at.
    const progress = progressOf(await ask(`/issues/${number}`).catch(() => null), releases);
    if (progress) found.set(number, progress);
  }
  return found;
}
