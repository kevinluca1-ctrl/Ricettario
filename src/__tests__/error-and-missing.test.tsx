import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { ErrorCatcher } from '@/components/ErrorCatcher';
import { MissingPage } from '@/components/MissingPage';
import { SignInHint } from '@/features/import/components/SignInHint';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
const mockReport = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
  },
  Stack: { Screen: () => null },
}));
jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockReport(...args),
}));

let broken = true;
function Screen() {
  if (broken) throw new Error('kitchen on fire');
  return <Text>All good</Text>;
}
const show = (ui: ReactElement) => render(<PaperProvider theme={lightTheme}>{ui}</PaperProvider>);

beforeAll(() => initI18n('en'));
beforeEach(() => {
  jest.clearAllMocks();
  broken = true;
  // React writes caught errors to the console; expected here.
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('a screen that breaks', () => {
  it('says so, keeps the message for a report, and can be tried again', async () => {
    await show(
      <ErrorCatcher>
        <Screen />
      </ErrorCatcher>,
    );
    expect(screen.getByText('Something went wrong here')).toBeTruthy();
    expect(screen.getByText('kitchen on fire')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(1);
    broken = false;
    await fireEvent.press(screen.getByTestId('error-retry'));
    expect(screen.getByText('All good')).toBeTruthy();
  });

  it('leads to the recipes, unless it is the whole app that broke', async () => {
    await show(
      <ErrorCatcher>
        <Screen />
      </ErrorCatcher>,
    );
    broken = false;
    await fireEvent.press(screen.getByTestId('error-home'));
    expect(mockReplace).toHaveBeenCalledWith('/');

    broken = true;
    await screen.rerender(
      <PaperProvider theme={lightTheme}>
        <ErrorCatcher key="app" outermost>
          <Screen />
        </ErrorCatcher>
      </PaperProvider>,
    );
    expect(screen.getByTestId('error-retry')).toBeTruthy();
    expect(screen.queryByTestId('error-home')).toBeNull();
  });
});

describe('a page that is gone', () => {
  it('offers the recycle bin for a recipe', async () => {
    await show(<MissingPage kind="recipe" />);
    expect(screen.getByText('This recipe no longer exists')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('missing-trash'));
    expect(mockReplace).toHaveBeenCalledWith('/trash');
  });

  it('leads home from an unknown address', async () => {
    await show(<MissingPage />);
    expect(screen.queryByTestId('missing-trash')).toBeNull();
    await fireEvent.press(screen.getByTestId('missing-home'));
    expect(mockDismissTo).toHaveBeenCalledWith('/');
  });
});

it('leads from an AI feature to the sign-in', async () => {
  await show(<SignInHint testID="hint" />);
  await fireEvent.press(screen.getByTestId('hint-settings'));
  expect(mockPush).toHaveBeenCalledWith('/settings/online');
});
