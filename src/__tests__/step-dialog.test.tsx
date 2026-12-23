import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { emptyStep, type StepFormRow } from '@/features/recipes/form';
import { StepDialog } from '@/features/recipes/components/StepDialog';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const mockIllustrate = jest.fn();
const mockImport = jest.fn();
let mockEmail: string | null = 'me@example.com';
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  illustrateWithAi: (...args: unknown[]) => mockIllustrate(...args),
}));
jest.mock('@/features/guide/GuideHint', () => ({ GuideHint: () => null }));
jest.mock('@/lib/photoFiles', () => ({
  importPhotoFromBase64: (...args: unknown[]) => mockImport(...args),
  resolvePhotoUri: (path: string) => path,
  deletePhotoFiles: jest.fn(),
}));

const photo = (path: string) => ({ path, thumbPath: null, width: 10, height: 10 });
const onSave = jest.fn();
const onDismiss = jest.fn();
const onStored = jest.fn();

async function open(step: Partial<StepFormRow> = {}) {
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <StepDialog
        step={{ ...emptyStep(), text: 'Fry the bacon.', ...step }}
        title="Carbonara"
        onDismiss={onDismiss}
        onSave={onSave}
        onPhotosStored={onStored}
      />
    </PaperProvider>,
  );
}
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const type = (text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId('step-text'), text));
const beside = () => press('modal-backdrop');

beforeEach(() => {
  jest.clearAllMocks();
  mockEmail = 'me@example.com';
  mockImport.mockResolvedValue(photo('photos/ai.jpg'));
  mockIllustrate.mockResolvedValue({
    ok: true,
    data: { image: { mediaType: 'image/jpeg', data: 'AAAA' }, promptVersion: 'x', model: 'flux' },
  });
  jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
});

// Found on the phone: a tap beside the window threw the edited text away without a word.
it('keeps an edited step when the user taps beside the window', async () => {
  await open();
  await type('Fry the  bacon slowly. ');
  await beside();
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ text: 'Fry the bacon slowly.' }));
  expect(onDismiss).not.toHaveBeenCalled();
});

it('just closes when nothing was changed, and discards only on the button that says so', async () => {
  await open();
  await beside();
  expect(onDismiss).toHaveBeenCalledTimes(1);
  await type('Something else');
  expect(screen.getByText('Discard')).toBeTruthy();
  await press('step-ok-discard');
  expect(onDismiss).toHaveBeenCalledTimes(2);
  expect(onSave).not.toHaveBeenCalled();
});

it('stays open and says why when what was entered cannot be kept', async () => {
  await open();
  await type('');
  await beside();
  expect(onSave).not.toHaveBeenCalled();
  expect(onDismiss).not.toHaveBeenCalled();
});

it('makes an AI image of the step and adds it, labelled, only on Keep', async () => {
  await open();
  await press('step-photo-ai');
  expect(mockIllustrate).toHaveBeenCalledWith({ title: 'Carbonara', step: 'Fry the bacon.' });
  await waitFor(() => expect(screen.getByTestId('step-photo-ai-draft')).toBeTruthy());
  // Not decided yet: neither a tap beside the window nor the button may lose it.
  await beside();
  expect(onDismiss).not.toHaveBeenCalled();
  expect(screen.getByTestId('step-ok')).toBeDisabled();
  expect(mockImport).not.toHaveBeenCalled();
  await press('step-photo-ai-keep');
  await press('step-ok');
  expect(onStored).toHaveBeenCalledWith(['photos/ai.jpg']);
  expect(onSave.mock.calls[0][0].photos).toEqual([
    expect.objectContaining({
      path: 'photos/ai.jpg',
      attribution: expect.objectContaining({ source: 'ai_illustration', author: 'flux' }),
    }),
  ]);
});

it('asks to sign in instead of calling the AI', async () => {
  mockEmail = null;
  await open();
  await press('step-photo-ai');
  expect(mockIllustrate).not.toHaveBeenCalled();
  expect(screen.getByTestId('step-photo-ai-error')).toBeTruthy();
});

it('changes the order of the photos once there is more than one', async () => {
  await open({ photos: [photo('a.jpg'), photo('b.jpg')] });
  await press('step-photo-reorder');
  await act(async () =>
    fireEvent(screen.getByTestId('reorder-row-1'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveUp' },
    }),
  );
  await press('reorder-done');
  await press('step-ok');
  const paths = onSave.mock.calls[0][0].photos.map((item: { path: string }) => item.path);
  expect(paths).toEqual(['b.jpg', 'a.jpg']);
});

it('offers no order for a single photo', async () => {
  await open({ photos: [photo('a.jpg')] });
  expect(screen.queryByTestId('step-photo-reorder')).toBeNull();
});
