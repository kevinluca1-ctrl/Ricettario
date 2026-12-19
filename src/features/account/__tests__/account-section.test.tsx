import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';
import { AccountSection } from '../AccountSection';
import { sendLoginLink, verifyLoginCode } from '../account';

jest.mock('../useAccount', () => ({
  useAccount: () => ({ configured: true, ready: true, email: null }),
}));
jest.mock('../account', () => ({
  sendLoginLink: jest.fn(async () => ({ ok: true })),
  verifyLoginCode: jest.fn(async () => false),
  signOut: jest.fn(),
}));

it('offers the emailed code after the link was sent, and says when it is wrong', async () => {
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <AccountSection />
    </PaperProvider>,
  );
  expect(screen.queryByTestId('account-code-input')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('account-email-input'), 'me@example.com');
  await fireEvent.press(screen.getByTestId('send-login-link'));
  expect(sendLoginLink).toHaveBeenCalledWith('me@example.com');

  await fireEvent.changeText(screen.getByTestId('account-code-input'), '123456');
  await fireEvent.press(screen.getByTestId('verify-login-code'));
  expect(verifyLoginCode).toHaveBeenCalledWith('me@example.com', '123456');
  expect(await screen.findByTestId('account-code-error')).toBeTruthy();
});
