import { fireEvent, render, screen, waitFor, act } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { WebPhotoDialog } from '@/features/photos/WebPhotoDialog';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const mockSearch = jest.fn();
jest.mock('@/features/photos/webPhotosClient', () => ({
  ...jest.requireActual('@/features/photos/webPhotosClient'),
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

async function open(onChoose = jest.fn(async () => undefined), db?: AppDb) {
  await initI18n('en');
  const database = db ?? (await createTestDb());
  await render(
    <PaperProvider theme={lightTheme}>
      <StaticDatabaseProvider db={database}>
        <WebPhotoDialog visible title="Carbonara" onChoose={onChoose} onDismiss={jest.fn()} />
      </StaticDatabaseProvider>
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

  it('does not search again for a title it has photos for', async () => {
    mockSearch.mockResolvedValue(
      Array.from({ length: 12 }, (_, n) => ({ ...PHOTO, id: `p${n + 1}` })),
    );
    const db = await createTestDb();
    await open(undefined, db);
    await waitFor(() => expect(screen.getByTestId('web-photo-p1')).toBeTruthy());
    await screen.unmount();
    await open(undefined, db);
    await waitFor(() => expect(screen.getByTestId('web-photo-p1')).toBeTruthy());
    expect(mockSearch).toHaveBeenCalledTimes(1);
  });

  it('searches again on "Try again" after a failure', async () => {
    mockSearch.mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce([PHOTO]);
    await open();
    await waitFor(() => expect(screen.getByTestId('web-photo-retry')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('web-photo-retry')));
    await waitFor(() => expect(screen.getByTestId('web-photo-p1')).toBeTruthy());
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
