import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import DictateStockScreen from '../../app/pantry/dictate';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listHomes } from '@/db/repositories/homes';
import { addInventoryItem, listInventory } from '@/db/repositories/pantry';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { dictatedStockSchema } from '@/features/import/ai/dictateStock';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockRead = jest.fn();
const mockGuard = jest.fn();
const mockBack = jest.fn();
type Listener = (event: unknown) => void;
const mockListeners: Record<string, Listener> = {};
const mockSpeech = {
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  addListener: (name: string, listener: Listener) => {
    mockListeners[name] = listener;
    return { remove: () => undefined };
  },
  requestMicrophonePermissionsAsync: jest.fn(),
  getSupportedLocales: jest.fn(),
  supportsOnDeviceRecognition: () => true,
  isRecognitionAvailable: () => true,
  androidTriggerOfflineModelDownload: jest.fn(),
};
let mockHasModule = true;
jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  requireOptionalNativeModule: () => (mockHasModule ? mockSpeech : null),
}));
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: jest.fn() },
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (active: boolean) => mockGuard(active),
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'a@b.c', ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  dictateStockWithAi: (...args: unknown[]) => mockRead(...args),
}));

let db: AppDb;
beforeEach(async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  jest.clearAllMocks();
  mockHasModule = true;
  mockSpeech.requestMicrophonePermissionsAsync.mockResolvedValue({ granted: true });
  mockSpeech.getSupportedLocales.mockResolvedValue({
    locales: ['en-US'],
    installedLocales: ['en-US'],
  });
  db = await createTestDb();
  runSeed(db);
});

const show = () =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <DictateStockScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
const press = async (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const say = async (name: string, event: unknown = {}) =>
  act(async () => mockListeners[name]?.(event));
const heard = (transcript: string, isFinal = true) =>
  say('result', { isFinal, results: [{ transcript }] });
const text = () => String(screen.getByTestId('dictate-text').props.value);

describe('speaking', () => {
  it('listens on the phone, goes on after a pause and collects what is final', async () => {
    jest.useFakeTimers();
    await show();
    await press('dictate-text-mic');
    expect(mockSpeech.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'en-US', requiresOnDeviceRecognition: true }),
    );
    await heard('two lit', false);
    expect(screen.getByTestId('dictate-text-interim')).toHaveTextContent('two lit');
    await heard('two litres of milk');
    await say('error', { error: 'no-speech' });
    await say('end');
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockSpeech.start).toHaveBeenCalledTimes(2);
    // Some phones end a round without calling the last words final.
    await heard('and butter', false);
    await press('dictate-text-mic');
    await say('end');
    await act(async () => jest.advanceTimersByTime(300));
    expect(mockSpeech.start).toHaveBeenCalledTimes(2);
    expect(text()).toBe('two litres of milk and butter');
    jest.useRealTimers();
  });

  it('asks once before the speech service of the phone gets the audio', async () => {
    mockSpeech.getSupportedLocales.mockResolvedValue({ locales: ['en-US'], installedLocales: [] });
    await show();
    await press('dictate-text-mic');
    expect(mockSpeech.start).not.toHaveBeenCalled();
    expect(screen.getByTestId('dictate-text-download')).toBeTruthy();
    await press('dictate-text-allow-service');
    expect(mockSpeech.start).toHaveBeenCalledWith(
      expect.objectContaining({ requiresOnDeviceRecognition: false }),
    );
    await press('dictate-text-mic');
    await press('dictate-text-mic');
    expect(mockSpeech.start).toHaveBeenCalledTimes(2);
  });

  it('says why it cannot listen, and typing works without the native part', async () => {
    mockSpeech.requestMicrophonePermissionsAsync.mockResolvedValue({ granted: false });
    const first = await show();
    await press('dictate-text-mic');
    expect(screen.getByTestId('dictate-text-problem')).toBeTruthy();
    await first.unmount();
    mockHasModule = false;
    await show();
    expect(screen.queryByTestId('dictate-text-mic')).toBeNull();
    expect(screen.getByTestId('dictate-text-no-mic')).toBeTruthy();
  });
});

const SPEECH =
  'In the fridge two litres of milk until 15 March 2031 and butter. ' +
  'In the freezer in the basement three packs of peas 400 g.';
const ANSWER = dictatedStockSchema.parse({
  items: [
    {
      name: 'Milk',
      heard: 'two litres of milk',
      quantity: 2,
      unit: 'l',
      place: 'p1',
      date: { type: 'calendar', day: 15, month: 3, year: 2031 },
      heardDate: 'until 15 March 2031',
    },
    { name: 'Butter', heard: 'butter' },
    {
      name: 'Peas',
      heard: 'three packs of peas 400 g',
      count: 3,
      quantity: 400,
      unit: 'g',
      newPlace: { kind: 'freezer', spot: 'Basement' },
    },
    { name: 'Caviar', heard: 'caviar' },
  ],
});
const dictate = async () => {
  await show();
  await act(async () => fireEvent.changeText(screen.getByTestId('dictate-text'), SPEECH));
  await press('dictate-read');
};
const stock = () =>
  listInventory(db)
    .map((item) => [item.name, item.quantity, item.unit, item.expiresOn, item.placeId])
    .sort();

describe('the list', () => {
  it('puts everything where it was said, after the tap, and adds the new place', async () => {
    addInventoryItem(db, {
      ingredientId: 'milk',
      name: 'Milk',
      quantity: 5,
      unit: 'l',
      location: 'fridge',
    });
    mockRead.mockResolvedValue({ ok: true, data: ANSWER });
    await dictate();
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({
        transcript: SPEECH,
        uiLanguage: 'en',
        places: expect.arrayContaining([{ key: 'p1', name: 'Fridge' }]),
      }),
    );
    expect(listInventory(db)).toHaveLength(1);
    expect(listHomes(db)[0]?.places).toHaveLength(4);
    expect(screen.getByTestId('dictate-row-said-3')).toHaveTextContent(/Not found in the text/);
    await press('dictate-save');
    const basement = listHomes(db)[0]?.places.find((place) => place.spot === 'Basement');
    expect(basement?.kind).toBe('freezer');
    expect(stock()).toEqual([
      ['Butter', null, null, null, 'home-1-fridge'],
      ['Milk', 2, 'l', '2031-03-15', 'home-1-fridge'],
      ['Peas', 1200, 'g', null, basement?.id],
    ]);
    expect(mockGuard).toHaveBeenLastCalledWith(false);
    expect(mockBack).toHaveBeenCalled();
  });

  it('a place that is not wanted is not added: the usual one is used', async () => {
    mockRead.mockResolvedValue({ ok: true, data: ANSWER });
    await dictate();
    await press('dictate-place-freezer:basement');
    await press('dictate-save');
    expect(listHomes(db)[0]?.places).toHaveLength(4);
    expect(stock()).toContainEqual(['Peas', 1200, 'g', null, 'home-1-freezer']);
  });

  it('a line can be corrected: date and place', async () => {
    mockRead.mockResolvedValue({ ok: true, data: ANSWER });
    await dictate();
    await press('dictate-row-said-2');
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('shelf-line-expires'), '2031-05-01'),
    );
    await press('shelf-line-place-freezer');
    await press('shelf-line-apply');
    await press('dictate-save');
    expect(listHomes(db)[0]?.places).toHaveLength(4);
    expect(stock()).toContainEqual(['Peas', 1200, 'g', '2031-05-01', 'home-1-freezer']);
  });

  it('keeps the text when nothing was found', async () => {
    mockRead.mockResolvedValue({ ok: false, error: 'ai_nothing_seen' });
    await dictate();
    expect(screen.getByTestId('dictate-error')).toBeTruthy();
    expect(text()).toBe(SPEECH);
  });
});
