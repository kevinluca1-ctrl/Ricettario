import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import SettingsScreen from '../../app/(tabs)/settings';
import NewsScreen from '../../app/news/index';
import NewsPicturesScreen from '../../app/news/pictures';
import { version as appVersion } from '../../package.json';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { LATEST_NEWS, NEWS } from '@/features/news/news';
import { NewsGate } from '@/features/news/NewsGate';
import { initI18n } from '@/i18n';
import de from '@/i18n/locales/de/news.json';
import en from '@/i18n/locales/en/news.json';
import it_ from '@/i18n/locales/it/news.json';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockPath = '/';
let mockUnlimited = false;
jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    get router() {
      return mockRouter;
    },
    usePathname: () => mockPath,
    Stack: {
      Screen: ({ options }: { options: { headerRight?: () => ReactNode } }) =>
        React.createElement(React.Fragment, null, options.headerRight?.()),
    },
  };
});
jest.mock('@/features/account/useAiAccess', () => ({
  useAiAccess: () => ({ unlimited: mockUnlimited }),
}));

async function show(node: ReactNode, recipes = 0) {
  const db = await createTestDb();
  runSeed(db);
  for (let i = 0; i < recipes; i += 1) createRecipe(db, { title: `Pesto ${i}` });
  const view = await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await act(async () => {});
  return view;
}
const seen = () => AsyncStorage.getItem(SETTING_KEYS.newsSeen);
const everybody = LATEST_NEWS.items.filter((item) => !('invited' in item));

beforeEach(async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  mockPath = '/';
  mockUnlimited = false;
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
});

describe('what is new, after an update', () => {
  it('opens once for somebody who has used the app before', async () => {
    await show(<NewsGate />, 1);
    expect(mockRouter.push).toHaveBeenCalledWith('/news/pictures');
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('opens without a recipe too, when the welcome was seen or an older version was explained', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.welcomeSeen, 'true');
    await show(<NewsGate />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    await AsyncStorage.setItem(SETTING_KEYS.newsSeen, '1.0.0');
    await show(<NewsGate />);
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });

  it('stays away when it was seen, and while something is shared into the app', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.newsSeen, LATEST_NEWS.version);
    await show(<NewsGate />, 1);
    await AsyncStorage.clear();
    mockPath = '/recipe/import';
    await show(<NewsGate />, 1);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('is not for somebody new: to them everything is, also after their first recipe', async () => {
    const view = await show(<NewsGate />);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await waitFor(async () => expect(await seen()).toBe(LATEST_NEWS.version));
    await view.unmount();
    await show(<NewsGate />, 1);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('the pictures', () => {
  it('begin with the version, go through everything back and forth, and end in the app', async () => {
    const view = await show(<NewsPicturesScreen />);
    expect(screen.getByText(`New in version ${LATEST_NEWS.version}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('news-show'));
    for (const [index, item] of everybody.entries()) {
      expect(screen.getByTestId('news-title')).toHaveTextContent(en.items[item.key].title);
      expect(screen.getByText(en.items[item.key].where)).toBeTruthy();
      if (index === 1) {
        await fireEvent.press(screen.getByTestId('news-back'));
        await fireEvent.press(screen.getByTestId('news-next'));
      }
      expect(mockRouter.back).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('news-next'));
    }
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(await seen()).toBeNull();
    // However it is left, it does not come back by itself.
    await view.unmount();
    await waitFor(async () => expect(await seen()).toBe(LATEST_NEWS.version));
  });

  it('can be left on the first page and on every other one', async () => {
    await show(<NewsPicturesScreen />);
    await fireEvent.press(screen.getByTestId('news-skip'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('news-show'));
    // Not "Skip tour": this is not the tour.
    expect(screen.getByText('Skip')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('news-skip-all'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
  });

  it('show the feedback page only to invited accounts, who are the ones that have it', async () => {
    mockUnlimited = true;
    await show(<NewsPicturesScreen />);
    await fireEvent.press(screen.getByTestId('news-show'));
    expect(screen.getByTestId('news-go-feedback')).toBeTruthy();
    mockUnlimited = false;
    await show(<NewsPicturesScreen />);
    await fireEvent.press(screen.getByTestId('news-show'));
    expect(screen.queryByTestId('news-go-feedback')).toBeNull();
  });
});

describe('in the settings', () => {
  it('has an entry, says everything as text, and shows the pictures again', async () => {
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByTestId('settings-news'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/news');

    await show(<NewsScreen />);
    expect(screen.getByText(`Version ${LATEST_NEWS.version}`)).toBeTruthy();
    for (const item of everybody) {
      const texts = en.items[item.key];
      expect(screen.getByText(texts.title)).toBeTruthy();
      expect(screen.getByText(texts.body)).toBeTruthy();
      expect(screen.getByText(texts.where)).toBeTruthy();
    }
    expect(screen.queryByText(en.items.feedback.title)).toBeNull();
    await fireEvent.press(screen.getByTestId('news-pictures'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/news/pictures');
  });
});

describe('the texts', () => {
  it('belong to the version of the app: every version says what is new', () => {
    expect(LATEST_NEWS.version).toBe(appVersion);
  });

  it('are complete in every language', () => {
    const keys = NEWS.flatMap((release) => release.items.map((item) => item.key));
    for (const locale of [de, en, it_]) {
      expect(Object.keys(locale.items).sort()).toEqual([...keys].sort());
      for (const key of keys) {
        for (const part of ['title', 'body', 'where'] as const) {
          expect(locale.items[key][part].length).toBeGreaterThan(3);
        }
      }
    }
  });
});
