import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Vibration } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import CookingModeScreen from '../../app/recipe/[id]/cook';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

const mockParams = { id: '', servings: '4' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Stack: {
    Screen: ({ options }: { options?: { headerRight?: () => ReactNode } }) =>
      options?.headerRight?.() ?? null,
  },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));

describe('cooking mode', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: 1_000_000 });
    jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function renderCooking() {
    const db = await createTestDb();
    runSeed(db);
    mockParams.id = createRecipe(db, {
      title: 'Risotto',
      steps: [
        { text: 'Toast the rice.', temperatureC: 160 },
        { text: 'Add stock little by little.', durationSec: 60, timer: true },
        { text: 'Stir in butter and cheese.' },
      ],
    });
    await initI18n('en');
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <CookingModeScreen />
          </StaticDatabaseProvider>
        </PaperProvider>
      </LanguageProvider>,
    );
  }

  it('shows one step at a time and moves forward and back', async () => {
    await renderCooking();
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(screen.getByTestId('cook-step-text')).toHaveTextContent('Toast the rice.');
    expect(screen.getByText('160 °C')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('cook-next')));
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('cook-previous')));
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
  });

  it('runs a step timer and vibrates when the time is up', async () => {
    await renderCooking();
    await act(async () => fireEvent.press(screen.getByTestId('cook-next')));
    expect(screen.getByTestId('cook-timer')).toHaveTextContent('1:00');

    await act(async () => fireEvent.press(screen.getByTestId('cook-timer-start')));
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('cook-timer')).toHaveTextContent('0:30');

    await act(async () => {
      jest.advanceTimersByTime(31_000);
    });
    expect(screen.getByTestId('cook-timer')).toHaveTextContent('Time is up!');
    expect(Vibration.vibrate).toHaveBeenCalledTimes(1);
  });
});
