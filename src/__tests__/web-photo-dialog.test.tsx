import { fireEvent, render, screen, waitFor, act } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { WebPhotoDialog } from '@/features/photos/WebPhotoDialog';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const mockSearch = jest.fn();
jest.mock('@/features/photos/webPhotosClient', () => ({
  searchWebPhotos: (...args: unknown[]) => mockSearch(...args),
}));

const PHOTO = {
  id: 'p1',
  thumbUrl: 'https://example.org/t.jpg',
  downloadUrl: 'https://example.org/f.jpg',
  attribution: {
    source: 'import' as const,
    license: 'CC BY 4.0',
    licenseUrl: null,
    author: 'Anna',
    sourceUrl: null,
  },
};

async function open(onChoose = jest.fn(async () => undefined)) {
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <WebPhotoDialog visible title="Carbonara" onChoose={onChoose} onDismiss={jest.fn()} />
    </PaperProvider>,
  );
  return onChoose;
}

describe('Browse web photos dialog', () => {
  beforeEach(() => mockSearch.mockReset());

  it('searches by the title and saves a photo only when one is tapped', async () => {
    mockSearch.mockResolvedValue([PHOTO]);
    const onChoose = await open();
    expect(mockSearch).toHaveBeenCalledWith('Carbonara');
    await waitFor(() => expect(screen.getByTestId('web-photo-p1')).toBeTruthy());
    expect(onChoose).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('web-photo-p1')));
    expect(onChoose).toHaveBeenCalledWith(PHOTO);
  });

  it('says when nothing was found, when the search is down, and when saving fails', async () => {
    mockSearch.mockResolvedValueOnce([]);
    await open();
    await waitFor(() => expect(screen.getByTestId('web-photo-empty')).toBeTruthy());
  });

  it('shows an error when the search fails', async () => {
    mockSearch.mockRejectedValue(new Error('down'));
    await open();
    await waitFor(() => expect(screen.getByTestId('web-photo-error')).toBeTruthy());
  });

  it('shows a message when the chosen photo cannot be saved', async () => {
    mockSearch.mockResolvedValue([PHOTO]);
    await open(jest.fn(async () => Promise.reject(new Error('x'))));
    await waitFor(() => expect(screen.getByTestId('web-photo-p1')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('web-photo-p1')));
    await waitFor(() => expect(screen.getByTestId('web-photo-failed')).toBeTruthy());
  });
});
