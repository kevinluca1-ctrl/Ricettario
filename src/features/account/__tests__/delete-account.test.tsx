import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';
import { AccountSection } from '../AccountSection';
import { deleteAccount, signOut } from '../account';

let mockEmail: string | null = 'me@example.com';
jest.mock('../useAccount', () => ({
  useAccount: () => ({ configured: true, ready: true, email: mockEmail }),
}));
jest.mock('../useAiAccess', () => ({
  useAiAccess: () => ({ configured: true, ready: true, open: true, blocked: null }),
}));
jest.mock('../account', () => ({
  sendLoginLink: jest.fn(),
  verifyLoginCode: jest.fn(),
  signOut: jest.fn(),
  deleteAccount: jest.fn(),
}));
const mockDelete = jest.mocked(deleteAccount);

const page = () => (
  <PaperProvider theme={lightTheme}>
    <AccountSection />
  </PaperProvider>
);

beforeEach(async () => {
  mockEmail = 'me@example.com';
  mockDelete.mockReset();
  await initI18n('en');
});

it('asks first, says what goes and what stays, and does nothing on cancel', async () => {
  await render(page());
  expect(screen.queryByTestId('confirm-delete-account')).toBeNull();
  await fireEvent.press(screen.getByTestId('delete-account'));
  expect(screen.getByText(/Your recipes and everything else on this phone stay/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(mockDelete).not.toHaveBeenCalled();
});

it('deletes after the question, once, and says so on the signed-out page', async () => {
  let finish: (result: 'deleted') => void = () => {};
  mockDelete.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  await render(page());
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.press(screen.getByTestId('confirm-delete-account'));
  // While the server works, neither row can be pressed again.
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.press(screen.getByTestId('sign-out'));
  expect(mockDelete).toHaveBeenCalledTimes(1);
  expect(signOut).not.toHaveBeenCalled();

  mockEmail = null;
  await act(async () => finish('deleted'));
  expect(screen.getByText('Account deleted. Your recipes are still on this phone.')).toBeTruthy();
  expect(screen.getByTestId('account-email-input')).toBeTruthy();
});

it.each([
  ['offline', 'No connection. Try again later.'],
  ['failed', 'The account could not be deleted. Try again later.'],
] as const)('keeps the account and says why (%s)', async (result, text) => {
  mockDelete.mockResolvedValue(result);
  await render(page());
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.press(screen.getByTestId('confirm-delete-account'));
  expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.getByTestId('account-email')).toBeTruthy();
});
