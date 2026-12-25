import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { initI18n } from '@/i18n';
import { legalUrl } from '@/lib/project';
import { lightTheme } from '@/theme';
import PrivacyScreen from '../../../../app/privacy';

let mockPage = '';
jest.mock('@/lib/project', () => {
  const real = jest.requireActual<typeof import('@/lib/project')>('@/lib/project');
  return { ...real, legalUrl: (language: string) => real.legalUrl(language, mockPage) };
});

const show = async (language: 'de' | 'it') => {
  await initI18n(language);
  await render(
    <PaperProvider theme={lightTheme}>
      <PrivacyScreen />
    </PaperProvider>,
  );
};

it('opens the page of the responsible person in the language of the app', async () => {
  mockPage = 'https://example.com/';
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await show('de');
  expect(screen.getByText('Impressum und Kontakt')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('legal-notice'));
  expect(open).toHaveBeenCalledWith('https://example.com/#de');
});

it('shows no dead link in a copy without such a page', async () => {
  mockPage = '';
  await show('it');
  expect(screen.queryByTestId('legal-notice')).toBeNull();
  expect(legalUrl('it')).toBeNull();
});
