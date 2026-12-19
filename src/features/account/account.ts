// Optional sign-in with an email link. Only the AI reading and TheMealDB need it;
// everything else works without an account.
import type { SupabaseClient } from '@supabase/supabase-js';

import { AUTH_REDIRECT, getSupabase } from './supabaseClient';

export type LoginError = 'unavailable' | 'invalid_email' | 'rate_limited' | 'offline';

export type LoginResult = { ok: true } | { ok: false; error: LoginError };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

/**
 * Sends the one-time sign-in link. An address without an account gets one: opening the link
 * proves the address is the user's. The spending limit per user is in the Edge Function.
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
      options: { emailRedirectTo: AUTH_REDIRECT, shouldCreateUser: true },
    });
    if (!error) return { ok: true };
    if (error.status === 429) return { ok: false, error: 'rate_limited' };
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
