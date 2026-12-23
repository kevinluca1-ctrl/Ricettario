// Whether the signed-in account may use the AI (docs/adr/0033). The server decides on every call;
// this only keeps the app from offering, or sending, what would be refused.
import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useSyncExternalStore } from 'react';

import { getSupabase } from './supabaseClient';
import { useAccount } from './useAccount';

/** `unknown`: offline, or a server without the table. The app then tries, and the server answers. */
type Access = 'open' | 'none' | 'unknown';

/** Why the AI is not offered; the names are those of the messages in `import.errors`. */
export type AiBlock = 'ai_sign_in' | 'ai_no_access';

/** An open account stays open for a while; a fresh approval should show on the next screen. */
const KEEP_MS: Readonly<Record<Access, number>> = { open: 300_000, none: 5_000, unknown: 5_000 };

type Known = { email: string; access: Access; at: number };
let known: Known | null = null;
let asking: string | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const current = () => known;

async function lookUp(client: SupabaseClient | null): Promise<Access> {
  if (!client) return 'unknown';
  try {
    // The table shows everybody only their own row.
    const { data, error } = await client.from('ai_access').select('plan').maybeSingle();
    if (error) return 'unknown';
    return data ? 'open' : 'none';
  } catch {
    return 'unknown';
  }
}

/** Asks the server once for this account, unless the last answer is still good. */
export async function checkAiAccess(
  email: string,
  client: SupabaseClient | null = getSupabase(),
  now: () => number = Date.now,
): Promise<void> {
  if (asking === email) return;
  if (known?.email === email && now() - known.at < KEEP_MS[known.access]) return;
  asking = email;
  const access = await lookUp(client);
  // Somebody else signed in meanwhile: this answer is not theirs.
  if (asking !== email) return;
  asking = null;
  known = { email, access, at: now() };
  listeners.forEach((listener) => listener());
}

/** For tests. */
export function forgetAiAccess() {
  known = null;
  asking = null;
}

/**
 * `blocked` says why the AI is not offered, or null. `ready` is false until it is settled: what
 * runs without a tap waits for it, so nothing is sent for an account that has no access.
 */
export function useAiAccess(): {
  configured: boolean;
  ready: boolean;
  open: boolean;
  blocked: AiBlock | null;
} {
  const { configured, email, ready } = useAccount();
  const answer = useSyncExternalStore(subscribe, current, current);
  useEffect(() => {
    if (ready && email !== null) void checkAiAccess(email);
  }, [ready, email]);
  const mine = answer !== null && answer.email === email ? answer.access : null;
  return {
    configured,
    ready: ready && (email === null || mine !== null),
    open: mine === 'open',
    blocked: email === null ? 'ai_sign_in' : mine === 'none' ? 'ai_no_access' : null,
  };
}
