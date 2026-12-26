import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { PaperProvider } from 'react-native-paper';

import FeedbackScreen from '../../app/feedback';
import SettingsScreen from '../../app/(tabs)/settings';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import {
  confirmFeedback,
  feedbackDraft,
  keepSaid,
  listFeedback,
  markSent,
  setProgress,
} from '@/db/repositories/feedback';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { FeedbackWatcher } from '@/features/feedback/FeedbackWatcher';
import { HelpButton } from '@/features/help/HelpButton';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockPreview = jest.fn();
const mockSend = jest.fn();
let mockParams: Record<string, string> = {};
let mockUnlimited = true;
let mockVersion = '1.0.2';

jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'a@example.com', ready: true }),
}));
jest.mock('@/features/account/useAiAccess', () => ({
  useAiAccess: () => ({ blocked: null, ready: true, open: true, unlimited: mockUnlimited }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  previewFeedbackWithAi: (...args: unknown[]) => mockPreview(...args),
  sendFeedbackToProject: (...args: unknown[]) => mockSend(...args),
}));
jest.mock('@/features/updates/updates', () => ({
  ...jest.requireActual('@/features/updates/updates'),
  installedVersion: () => mockVersion,
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { push: (to: unknown) => mockPush(to), back: () => mockBack(), canGoBack: () => true },
}));

const PREVIEW = {
  kind: 'bug',
  title: 'Oven temperature is hard to read',
  text: 'While cooking, the temperature in the steps is too small.',
  own: null,
  similar: null as null | { number: number; title: string },
};
const SAID = 'The oven temperature is so small, I can hardly read it.';

let db: AppDb;
const show = (node: ReactElement, language: 'en' | 'de' = 'en') =>
  render(
    <LanguageProvider initialPreference={language} initialLanguage={language}>
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const say = (text = SAID) =>
  act(async () => fireEvent.changeText(screen.getByTestId('feedback-said'), text));
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

beforeEach(async () => {
  await AsyncStorage.clear();
  db = await createTestDb();
  await initI18n('en');
  mockParams = { page: 'cooking' };
  mockUnlimited = true;
  mockVersion = '1.0.2';
  jest.clearAllMocks();
  mockPreview.mockResolvedValue({ ok: true, preview: PREVIEW });
  mockSend.mockResolvedValue({ ok: true, number: 13 });
});

describe('giving feedback', () => {
  it('shows what will be public first and sends exactly that', async () => {
    await show(<FeedbackScreen />);
    await say();
    await press('feedback-next');
    expect(mockPreview).toHaveBeenCalledWith({
      said: SAID,
      page: 'Cooking mode',
      uiLanguage: 'en',
    });
    expect(screen.getByText(PREVIEW.title)).toBeTruthy();
    expect(screen.getByText(PREVIEW.text)).toBeTruthy();
    expect(screen.getByText('Page: Cooking mode')).toBeTruthy();
    expect(screen.getByText(/without your name/)).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalled();

    await press('feedback-send');
    expect(mockSend.mock.calls[0][0]).toMatchObject({
      title: PREVIEW.title,
      text: PREVIEW.text,
      page: 'Cooking mode',
      language: 'en',
      similar: null,
    });
    expect(listFeedback(db)).toMatchObject([{ status: 'sent', issue: 13 }]);
    expect(screen.getByTestId('feedback-thanks')).toBeTruthy();
  });

  it('goes back to the own words with "Change"', async () => {
    await show(<FeedbackScreen />);
    await say();
    await press('feedback-next');
    await press('feedback-change');
    expect(screen.getByTestId('feedback-said').props.value).toBe(SAID);
    expect(listFeedback(db)).toEqual([]);
  });

  it('shows the text in the own language, and the English one on request', async () => {
    mockPreview.mockResolvedValue({
      ok: true,
      preview: { ...PREVIEW, own: { title: 'Temperatur zu klein', text: 'Kaum lesbar.' } },
    });
    await initI18n('de');
    await show(<FeedbackScreen />, 'de');
    await say();
    await press('feedback-next');
    expect(mockPreview.mock.calls[0][0]).toMatchObject({ page: 'Cooking mode', uiLanguage: 'de' });
    expect(screen.getByText('Temperatur zu klein')).toBeTruthy();
    expect(screen.queryByText(PREVIEW.title)).toBeNull();
    await press('feedback-english');
    expect(screen.getByText(PREVIEW.title)).toBeTruthy();
  });

  it('is added to a similar one, unless it is something else', async () => {
    mockPreview.mockResolvedValue({
      ok: true,
      preview: { ...PREVIEW, similar: { number: 12, title: 'Larger text while cooking' } },
    });
    await show(<FeedbackScreen />);
    await say();
    await press('feedback-next');
    expect(screen.getByText(/Larger text while cooking/)).toBeTruthy();
    await press('feedback-send');
    expect(mockSend.mock.calls[0][0]).toMatchObject({ similar: 12 });

    await press('feedback-more');
    await say();
    await press('feedback-next');
    await press('feedback-other');
    await press('feedback-send');
    expect(mockSend.mock.calls[1][0]).toMatchObject({ similar: null });
  });

  it('keeps the words when the page is closed or there is no connection', async () => {
    mockPreview.mockResolvedValue({ ok: false, error: 'ai_offline' });
    await show(<FeedbackScreen />);
    await say();
    await press('feedback-next');
    expect(screen.getByTestId('feedback-problem')).toBeTruthy();
    expect(feedbackDraft(db)).toMatchObject({ said: SAID });
    await act(async () => screen.unmount());
    mockParams = {};
    await show(<FeedbackScreen />);
    expect(screen.getByTestId('feedback-said').props.value).toBe(SAID);
  });

  it('waits on the phone after "Send" without a connection, and goes out by itself', async () => {
    mockSend.mockResolvedValueOnce({ ok: false, error: 'ai_offline' });
    await show(<FeedbackScreen />);
    await say();
    await press('feedback-next');
    await press('feedback-send');
    expect(screen.getByText(/goes out by itself/)).toBeTruthy();
    expect(listFeedback(db)).toMatchObject([{ status: 'confirmed' }]);
    const first = mockSend.mock.calls[0][0].id;
    await act(async () => screen.unmount());

    await show(<FeedbackWatcher />);
    await settle();
    expect(mockSend.mock.calls[1][0].id).toBe(first);
    expect(listFeedback(db)).toMatchObject([{ status: 'sent', issue: 13 }]);
  });

  it('lists what was sent and what became of it', async () => {
    keepSaid(db, { id: 'a', said: 'x', page: null });
    confirmFeedback(db, 'a', { title: 'Larger text', payload: '{}' });
    await show(<FeedbackScreen />);
    expect(screen.getByText('Larger text')).toBeTruthy();
    expect(screen.getByText('Not sent yet. It goes out by itself.')).toBeTruthy();
  });
});

describe('who sees it', () => {
  it('is in the settings and behind the question mark of family and friends', async () => {
    await show(<SettingsScreen />);
    await press('settings-feedback');
    expect(mockPush).toHaveBeenCalledWith('/feedback');
    await act(async () => screen.unmount());
    await show(<HelpButton topic="cooking" />);
    await press('help-cooking');
    await press('help-feedback');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/feedback', params: { page: 'cooking' } });
  });

  it('is nowhere for anybody else, and nothing is sent for them', async () => {
    mockUnlimited = false;
    keepSaid(db, { id: 'a', said: 'x', page: null });
    confirmFeedback(db, 'a', { title: 'Larger text', payload: '{}' });
    await show(
      <>
        <SettingsScreen />
        <HelpButton topic="cooking" />
        <FeedbackWatcher />
      </>,
    );
    await press('help-cooking');
    await settle();
    expect(screen.queryByTestId('settings-feedback')).toBeNull();
    expect(screen.queryByTestId('help-feedback')).toBeNull();
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe('what became of it', () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

  it('waits with the good news until that version is installed', async () => {
    keepSaid(db, { id: 'a', said: 'x', page: null });
    confirmFeedback(db, 'a', { title: 'Larger text', payload: '{}' });
    markSent(db, 'a', 13);
    setProgress(db, 'a', { status: 'done', version: '1.0.2' });
    mockVersion = '1.0.1';
    await show(<FeedbackWatcher />);
    await settle();
    expect(screen.queryByText(/Done in version/)).toBeNull();
    await act(async () => screen.unmount());
    mockVersion = '1.0.2';
    await show(<FeedbackWatcher />);
    await settle();
    expect(screen.getByText(/Done in version 1.0.2/)).toBeTruthy();
  });

  it('says once in which version it is done', async () => {
    keepSaid(db, { id: 'a', said: 'x', page: null });
    confirmFeedback(db, 'a', { title: 'Larger text', payload: '{}' });
    markSent(db, 'a', 13);
    const asked = jest.fn(async (url: string) =>
      answer(
        url.includes('/issues/13')
          ? { state: 'closed', state_reason: 'completed', closed_at: '2026-12-27T00:00:00Z' }
          : [{ tag_name: 'v1.0.2', published_at: '2026-12-28T00:00:00Z' }],
      ),
    );
    global.fetch = asked as unknown as typeof fetch;
    await show(<FeedbackWatcher />);
    await settle();
    expect(screen.getByText('Done in version 1.0.2: “Larger text”')).toBeTruthy();
    await act(async () => screen.unmount());
    asked.mockClear();
    await show(<FeedbackWatcher />);
    await settle();
    expect(screen.queryByText(/Done in version/)).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});
