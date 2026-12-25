// Optional sign-in with an email link. Only the AI reading and TheMealDB need it;
// everything else works without an account.
import type { SupabaseClient } from '@supabase/supabase-js';

import { AUTH_REDIRECT, getSupabase } from './supabaseClient';

export type LoginError =
  'unavailable' | 'no_account' | 'invalid_email' | 'rate_limited' | 'offline';

export type LoginResult = { ok: true } | { ok: false; error: LoginError };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

/** How the server says that the address has no account, and that it makes no new one. */
const NO_ACCOUNT: readonly unknown[] = ['otp_disabled', 'signup_disabled'];

/**
 * Sends the one-time sign-in link to an address that has an account. A new address gets none:
 * for now the owner adds accounts (docs/adr/0034).
 */
export async function sendLoginLink(
  email: string,
  client: SupabaseClient | null = getSupabase(),
): Promise<LoginResult> {
  if (!client) return { ok: false, error: 'unavailable' };
  if (!isEmail(email)) return { ok: false, error: 'invalid_email' };
  try {
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: AUTH_REDIRECT, shouldCreateUser: false },
    });
    if (!error) return { ok: true };
    if (error.status === 429) return { ok: false, error: 'rate_limited' };
    if (NO_ACCOUNT.includes(error.code)) return { ok: false, error: 'no_account' };
    return { ok: false, error: error.status === undefined ? 'offline' : 'unavailable' };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

/**
 * Signs in with the code from the same email (the template carries `{{ .Token }}`). This
 * needs no link to open the app, so a mail app or browser that swallows the app link cannot
 * block the login. True when the code was right.
 */
export async function verifyLoginCode(
  email: string,
  code: string,
  client: SupabaseClient | null = getSupabase(),
): Promise<boolean> {
  const token = code.replace(/\s/g, '');
  if (!client || !isEmail(email) || !/^\d{6,10}$/.test(token)) return false;
  try {
    const { data, error } = await client.auth.verifyOtp({
      email: email.trim(),
      token,
      type: 'email',
    });
    return !error && data.session !== null;
  } catch {
    return false;
  }
}

/** The part of the callback address the app needs: the code to swap for a session. */
export function loginCode(params: { code?: string | string[]; error?: string | string[] }) {
  const code = Array.isArray(params.code) ? params.code[0] : params.code;
  return params.error || !code ? null : code;
}

/** Finishes the sign-in after the user opened the link on this phone. */
export async function completeLogin(
  code: string,
  client: SupabaseClient | null = getSupabase(),
): Promise<boolean> {
  if (!client) return false;
  try {
    const { error } = await client.auth.exchangeCodeForSession(code);
    return !error;
  } catch {
    return false;
  }
}

export async function signOut(client: SupabaseClient | null = getSupabase()): Promise<void> {
  try {
    await client?.auth.signOut();
  } catch {
    // Offline: the local session is still removed by supabase-js.
  }
}

export type DeleteResult = 'deleted' | 'offline' | 'failed';

/**
 * Deletes the account on the server with everything kept about it, then signs out here. Recipes
 * and all else on the phone stay. `offline` can also mean that only the answer got lost; asking
 * again does no harm.
 */
export async function deleteAccount(
  client: SupabaseClient | null = getSupabase(),
): Promise<DeleteResult> {
  if (!client) return 'failed';
  try {
    // No argument: the server takes the account from the sign-in, so it can be no other one.
    const { error, status } = await client.rpc('delete_own_account');
    if (error) return status === 0 ? 'offline' : 'failed';
  } catch {
    return 'offline';
  }
  try {
    // `local` clears this phone before it asks the server, so it also works without a connection.
    await client.auth.signOut({ scope: 'local' });
  } catch {
    // The account is gone, and with it every sign-in.
  }
  return 'deleted';
}
