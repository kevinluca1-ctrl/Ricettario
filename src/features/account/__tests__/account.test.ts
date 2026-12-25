import type { SupabaseClient } from '@supabase/supabase-js';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  completeLogin,
  deleteAccount,
  isEmail,
  loginCode,
  sendLoginLink,
  signOut,
  verifyLoginCode,
} from '../account';

function client(auth: Record<string, jest.Mock>) {
  return { auth } as unknown as SupabaseClient;
}

describe('account', () => {
  it('checks the address before asking the server', async () => {
    const signInWithOtp = jest.fn();
    expect(await sendLoginLink('not an email', client({ signInWithOtp }))).toEqual({
      ok: false,
      error: 'invalid_email',
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
    expect(isEmail(' a@b.co ')).toBe(true);
  });

  it('sends the link with the app address, and makes no account for a new one', async () => {
    const signInWithOtp = jest.fn(async () => ({ error: null }));
    expect(await sendLoginLink(' me@example.com ', client({ signInWithOtp }))).toEqual({
      ok: true,
    });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      options: { emailRedirectTo: 'ricettario://auth/callback', shouldCreateUser: false },
    });
  });

  it('tells apart too many requests, no connection and other refusals', async () => {
    const fail = (error: object) => client({ signInWithOtp: jest.fn(async () => ({ error })) });
    expect(await sendLoginLink('a@b.co', fail({ status: 429 }))).toEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(await sendLoginLink('a@b.co', fail({ status: undefined }))).toEqual({
      ok: false,
      error: 'offline',
    });
    expect(await sendLoginLink('a@b.co', fail({ status: 422 }))).toEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(await sendLoginLink('a@b.co', null)).toEqual({ ok: false, error: 'unavailable' });
  });

  it.each(['otp_disabled', 'signup_disabled'])(
    'says that there is no account for the address (%s)',
    async (code) => {
      const signInWithOtp = jest.fn(async () => ({ error: { status: 422, code } }));
      expect(await sendLoginLink('new@example.com', client({ signInWithOtp }))).toEqual({
        ok: false,
        error: 'no_account',
      });
    },
  );

  it('reads the code from the callback address', () => {
    expect(loginCode({ code: 'abc' })).toBe('abc');
    expect(loginCode({ code: ['abc'] })).toBe('abc');
    expect(loginCode({})).toBeNull();
    expect(loginCode({ code: 'abc', error: 'access_denied' })).toBeNull();
  });

  it('swaps the code for a session', async () => {
    const exchangeCodeForSession = jest.fn(async () => ({ error: null }));
    expect(await completeLogin('abc', client({ exchangeCodeForSession }))).toBe(true);
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc');
    const bad = jest.fn(async () => ({ error: { message: 'expired' } }));
    expect(await completeLogin('abc', client({ exchangeCodeForSession: bad }))).toBe(false);
    expect(await completeLogin('abc', null)).toBe(false);
  });

  it('signs out even when offline', async () => {
    const out = jest.fn(async () => {
      throw new Error('offline');
    });
    await expect(signOut(client({ signOut: out }))).resolves.toBeUndefined();
  });

  it('signs in with the emailed code, and refuses codes of the wrong shape before asking', async () => {
    const verifyOtp = jest.fn(async () => ({ data: { session: {} }, error: null }));
    expect(await verifyLoginCode(' me@example.com ', '123 456', client({ verifyOtp }))).toBe(true);
    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      token: '123456',
      type: 'email',
    });
    verifyOtp.mockClear();
    expect(await verifyLoginCode('me@example.com', '12ab', client({ verifyOtp }))).toBe(false);
    expect(await verifyLoginCode('nope', '123456', client({ verifyOtp }))).toBe(false);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it('reports a wrong code, an answer without a session and a lost connection as false', async () => {
    const wrong = client({
      verifyOtp: jest.fn(async () => ({ data: {}, error: { status: 403 } })),
    });
    expect(await verifyLoginCode('a@b.co', '123456', wrong)).toBe(false);
    const noSession = client({
      verifyOtp: jest.fn(async () => ({ data: { session: null }, error: null })),
    });
    expect(await verifyLoginCode('a@b.co', '123456', noSession)).toBe(false);
    const offline = client({
      verifyOtp: jest.fn(async () => {
        throw new Error('network');
      }),
    });
    expect(await verifyLoginCode('a@b.co', '123456', offline)).toBe(false);
    expect(await verifyLoginCode('a@b.co', '123456', null)).toBe(false);
  });
});

describe('deleting the account', () => {
  const server = (answer: () => Promise<object>, signOutAnswer = async () => ({ error: null })) => {
    const rpc = jest.fn(answer);
    const out = jest.fn(signOutAnswer);
    return { rpc, out, client: { rpc, auth: { signOut: out } } as unknown as SupabaseClient };
  };

  it('deletes on the server first, then signs out on this phone', async () => {
    const { rpc, out, client: c } = server(async () => ({ error: null, status: 204 }));
    expect(await deleteAccount(c)).toBe('deleted');
    // Nothing is passed along: the server takes the account from the sign-in itself.
    expect(rpc).toHaveBeenCalledWith('delete_own_account');
    // `local` clears the phone even if the connection is lost right after the deletion.
    expect(out).toHaveBeenCalledWith({ scope: 'local' });
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(out.mock.invocationCallOrder[0]!);
  });

  it('stays signed in when nothing was deleted, and tells no connection from a refusal', async () => {
    const offline = server(async () => ({ error: { message: 'FetchError' }, status: 0 }));
    expect(await deleteAccount(offline.client)).toBe('offline');
    const thrown = server(async () => {
      throw new Error('network');
    });
    expect(await deleteAccount(thrown.client)).toBe('offline');
    const missing = server(async () => ({ error: { code: 'PGRST202' }, status: 404 }));
    expect(await deleteAccount(missing.client)).toBe('failed');
    for (const { out } of [offline, thrown, missing]) expect(out).not.toHaveBeenCalled();
    expect(await deleteAccount(null)).toBe('failed');
  });

  it('counts as deleted when only the sign-out fails', async () => {
    const { client: c } = server(
      async () => ({ error: null, status: 204 }),
      async () => {
        throw new Error('network');
      },
    );
    expect(await deleteAccount(c)).toBe('deleted');
  });

  it('can only ever reach the account that asks', () => {
    const sql = readFileSync(
      join(process.cwd(), 'supabase/migrations/20261224000000_delete_own_account.sql'),
      'utf8',
    )
      .replace(/--.*$/gm, '')
      .replace(/\s+/g, ' ');
    expect(sql).toContain('function public.delete_own_account() returns void');
    expect(sql.match(/delete from[^;]*;/g)).toEqual([
      'delete from auth.users where id = auth.uid();',
    ]);
    expect(sql).toContain("security definer set search_path = ''");
    expect(sql).toContain('from public, anon, authenticated;');
    expect(sql.match(/grant [^;]*;/g)).toEqual([
      'grant execute on function public.delete_own_account() to authenticated;',
    ]);
  });
});
