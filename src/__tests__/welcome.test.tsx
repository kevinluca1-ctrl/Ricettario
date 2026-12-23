import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import TourScreen from '../../app/tour';
import WelcomeScreen from '../../app/welcome';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { createTestDb } from '@/db/testing/testDb';
import { resetGuide, useGuide } from '@/features/guide/store';
import { TOUR_STEPS } from '@/features/welcome/tour';
import { WelcomeGate } from '@/features/welcome/WelcomeGate';
import { initI18n } from '@/i18n';
import de from '@/i18n/locales/de/welcome.json';
import en from '@/i18n/locales/en/welcome.json';
import it_ from '@/i18n/locales/it/welcome.json';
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

const show = (node: ReactNode) =>
  render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>{node}</PaperProvider>
    </LanguageProvider>,
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  mockPath = '/';
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
});

describe('welcome gate', () => {
  const gate = async (withRecipe = false) => {
    const db = await createTestDb();
    if (withRecipe) createRecipe(db, { title: 'Pesto' });
    await show(
      <StaticDatabaseProvider db={db}>
        <WelcomeGate />
      </StaticDatabaseProvider>,
    );
    await act(async () => {});
  };

  it('opens the welcome screen once for someone new', async () => {
    await gate();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('stays away after it was seen, with recipes, and while something is shared in', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.welcomeSeen, 'true');
    await gate();
    await AsyncStorage.clear();
    await gate(true);
    mockPath = '/recipe/import';
    await gate();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('welcome screen', () => {
  it('shows the logo and starts the guide or goes straight into the app', async () => {
    const view = await show(<WelcomeScreen />);
    expect(screen.getByTestId('wordmark').props.accessibilityLabel).toBe('Ricettario');
    await fireEvent.press(screen.getByTestId('welcome-guide'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('welcome-skip'));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(await AsyncStorage.getItem(SETTING_KEYS.welcomeSeen)).toBeNull();
    await view.unmount();
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(SETTING_KEYS.welcomeSeen)).toBe('true'),
    );
    const guide = await renderHook(() => useGuide());
    expect(guide.result.current.chapter).toBe('recipe');
    resetGuide();
  });
});

describe('tour', () => {
  it('walks through every feature, back and forth, and closes at the end', async () => {
    await show(<TourScreen />);
    for (const [index, step] of TOUR_STEPS.entries()) {
      expect(screen.getByTestId('tour-title')).toHaveTextContent(en.tour.steps[step.key].title);
      if (index === 1) {
        await fireEvent.press(screen.getByTestId('tour-back'));
        await fireEvent.press(screen.getByTestId('tour-next'));
      }
      expect(mockRouter.back).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('tour-next'));
    }
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('can be skipped as a whole, and a step can be picked or opened', async () => {
    await show(<TourScreen />);
    await fireEvent.press(screen.getByTestId('tour-go-pantry'));
    expect(screen.getByText('Your pantry')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tour-show'));
    expect(mockRouter.push).toHaveBeenCalledWith('/pantry');
    await fireEvent.press(screen.getByTestId('tour-skip-all'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('goes to the recipes when it was opened without a screen below', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    await show(<TourScreen />);
    await fireEvent.press(screen.getByTestId('tour-skip-all'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('has complete texts in every language', () => {
    for (const locale of [de, en, it_]) {
      expect(Object.keys(locale.tour.steps)).toEqual(TOUR_STEPS.map((step) => step.key));
      for (const step of TOUR_STEPS) {
        const texts = locale.tour.steps[step.key];
        for (const key of ['title', 'body', 'a', 'b', 'c'] as const) {
          expect(texts[key].length).toBeGreaterThan(3);
        }
      }
    }
  });
});
