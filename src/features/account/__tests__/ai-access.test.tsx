import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { PaperProvider } from 'react-native-paper';

import { ProfileAvatar } from '@/features/profile/ProfileAvatar';
import { ProfileHead } from '@/features/profile/ProfileHead';
import { AiHint } from '@/features/import/components/AiHint';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

import { AccountSection } from '../AccountSection';
import { checkAiAccess, forgetAiAccess, useAiAccess } from '../useAiAccess';

const mockAccount = { configured: true, ready: true, email: 'a@example.test' as string | null };
jest.mock('../useAccount', () => ({ useAccount: () => mockAccount }));
/** No answer by itself: every test says what the server answers. */
let mockAnswer: () => Promise<unknown> = () => new Promise(() => undefined);
let mockAsked = 0;
const mockClient = {
  from: (table: string) => ({
    select: () => ({
      maybeSingle: () => {
        mockAsked += 1;
        if (table !== 'ai_access') throw new Error(table);
        return mockAnswer();
      },
    }),
  }),
} as unknown as SupabaseClient;
jest.mock('../supabaseClient', () => ({ getSupabase: () => mockClient }));

const APPROVED = async () => ({ data: { plan: 'family' }, error: null });
const NOBODY = async () => ({ data: null, error: null });

let seen: ReturnType<typeof useAiAccess>;
function Probe() {
  const state = useAiAccess();
  useEffect(() => {
    seen = state;
  });
  return <AiHint blocked={state.blocked} testID="hint" />;
}
const show = (element: React.ReactElement) =>
  render(<PaperProvider theme={lightTheme}>{element}</PaperProvider>);

beforeAll(() => initI18n('en'));
beforeEach(async () => {
  await AsyncStorage.clear();
  forgetAiAccess();
  mockAccount.email = 'a@example.test';
  mockAsked = 0;
  mockAnswer = () => new Promise(() => undefined);
});

describe('who may use the AI (ADR-0033)', () => {
  it('is not settled before the server has answered, so nothing is sent by itself', async () => {
    await show(<Probe />);
    expect(seen).toMatchObject({ ready: false, open: false, blocked: null });
  });

  it('opens the AI for an approved account and asks only once', async () => {
    mockAnswer = APPROVED;
    await show(
      <>
        <Probe />
        <Probe />
      </>,
    );
    expect(seen).toMatchObject({ ready: true, open: true, blocked: null });
    expect(screen.queryByTestId('hint')).toBeNull();
    expect(mockAsked).toBe(1);
  });

  it('says that the AI needs an invitation, in place of the action', async () => {
    mockAnswer = NOBODY;
    await show(<Probe />);
    expect(seen).toMatchObject({ ready: true, open: false, blocked: 'ai_no_access' });
    expect(screen.getByTestId('hint-no-access')).toBeTruthy();
    expect(screen.getByText('AI by invitation only')).toBeTruthy();
    expect(screen.queryByTestId('hint-settings')).toBeNull();
  });

  it('tries anyway when it cannot ask: the server decides', async () => {
    mockAnswer = async () => ({ data: null, error: { code: 'PGRST205' } });
    await show(<Probe />);
    expect(seen).toMatchObject({ ready: true, open: false, blocked: null });
    forgetAiAccess();
    await act(() => checkAiAccess('a@example.test', null));
    expect(seen).toMatchObject({ ready: true, blocked: null });
  });

  it('leads to the sign-in when nobody is signed in, without asking the server', async () => {
    mockAccount.email = null;
    await show(<Probe />);
    expect(seen).toMatchObject({ ready: true, blocked: 'ai_sign_in' });
    expect(screen.getByTestId('hint-settings')).toBeTruthy();
    expect(mockAsked).toBe(0);
  });

  it('notices a fresh approval on the next look, and keeps a good answer for a while', async () => {
    let now = 0;
    const look = () => checkAiAccess('a@example.test', mockClient, () => now);
    mockAnswer = NOBODY;
    await look();
    now = 1_000;
    await look();
    expect(mockAsked).toBe(1);
    now = 6_000;
    mockAnswer = APPROVED;
    await look();
    expect(mockAsked).toBe(2);
    now = 60_000;
    await look();
    expect(mockAsked).toBe(2);
  });

  it('never gives one account the answer for another', async () => {
    let answerFirst: (value: unknown) => void = () => undefined;
    mockAnswer = () => new Promise((resolve) => (answerFirst = resolve));
    const first = checkAiAccess('a@example.test', mockClient);
    mockAnswer = NOBODY;
    await checkAiAccess('b@example.test', mockClient);
    answerFirst({ data: { plan: 'family' }, error: null });
    await first;
    mockAccount.email = 'b@example.test';
    await show(<Probe />);
    expect(seen.blocked).toBe('ai_no_access');
  });
});

describe('an account of family and friends', () => {
  const profile = { name: 'Rita', photo: null };
  const ring = () => screen.queryByTestId('profile-ring');

  it('has a ring around the photo and the kind of account under the name', async () => {
    mockAnswer = APPROVED;
    await show(<ProfileHead profile={{ ...profile, about: '' }} />);
    expect(ring()).toBeTruthy();
    expect(screen.getByTestId('profile-plan')).toHaveTextContent('AI unlimited');
  });

  it('is recognised without the internet as well', async () => {
    mockAnswer = APPROVED;
    await act(() => checkAiAccess('a@example.test', mockClient));
    forgetAiAccess();
    mockAnswer = async () => Promise.reject(new Error('offline'));
    await show(<ProfileAvatar profile={profile} size={48} />);
    await waitFor(() => expect(ring()).toBeTruthy());
  });

  it('is no other account: not one with a limit, and nobody who is not signed in', async () => {
    mockAnswer = async () => ({ data: { plan: 'free' }, error: null });
    await show(<ProfileHead profile={{ ...profile, about: '' }} />);
    expect(seen).toBeDefined();
    expect(ring()).toBeNull();
    expect(screen.queryByTestId('profile-plan')).toBeNull();
    await act(async () => screen.unmount());

    mockAccount.email = null;
    await show(<ProfileAvatar profile={profile} size={48} />);
    expect(ring()).toBeNull();
  });
});

describe('the account page', () => {
  it('names the kind of account when it has no limit', async () => {
    mockAnswer = APPROVED;
    await show(<AccountSection />);
    expect(screen.getByText('AI unlimited')).toBeTruthy();
  });

  it('says whether the AI is open for this account', async () => {
    mockAnswer = APPROVED;
    await show(<AccountSection />);
    expect(screen.getByTestId('account-ai-open')).toBeTruthy();
    expect(screen.queryByTestId('account-ai-closed')).toBeNull();
  });

  it('says so when it is not', async () => {
    mockAnswer = NOBODY;
    await show(<AccountSection />);
    expect(screen.getByTestId('account-ai-closed')).toBeTruthy();
    expect(screen.queryByTestId('account-ai-open')).toBeNull();
  });
});
