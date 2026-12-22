import type { SupabaseClient } from '@supabase/supabase-js';

import {
  completeLogin,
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

  it('sends the link with the app address; a new address gets an account', async () => {
    const signInWithOtp = jest.fn(async () => ({ error: null }));
    expect(await sendLoginLink(' me@example.com ', client({ signInWithOtp }))).toEqual({
      ok: true,
    });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      options: { emailRedirectTo: 'ricettario://auth/callback', shouldCreateUser: true },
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
