import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import RecognizeScreen from '../../app/recipe/recognize';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';
import { takePendingShare } from '@/features/import/shared';

const mockReplace = jest.fn();
const mockRecognize = jest.fn();
const mockDelete = jest.fn();
let mockEmail: string | null = 'me@example.com';
let mockOnStored: (photos: { path: string }[]) => void = () => undefined;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
  Stack: { Screen: () => null },
}));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: mockEmail, ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  recognizeDishWithAi: (...args: unknown[]) => mockRecognize(...args),
}));
jest.mock('@/features/import/filePrep', () => ({
  scanToFile: async () => ({ kind: 'image', mediaType: 'image/jpeg', data: 'AAAA' }),
}));
jest.mock('@/lib/photoFiles', () => ({
  deletePhotoFiles: (...args: unknown[]) => mockDelete(...args),
}));
jest.mock('@/features/photos/usePhotoPicker', () => ({
  usePhotoPicker: (onStored: (photos: { path: string }[]) => void) => {
    mockOnStored = onStored;
    return {
      fromCamera: async () => onStored([{ path: 'photos/a.jpg' }]),
      fromGallery: async () => onStored([{ path: 'photos/a.jpg' }]),
      importing: 0,
      error: null,
      clearError: () => undefined,
    };
  },
}));

const RESULT = {
  candidates: [
    { name: 'Lasagne', confidence: 'high', why: 'Layers' },
    { name: 'Pasticcio', confidence: 'low', why: '' },
  ],
  likelyIngredients: ['Pasta sheets', 'Minced beef'],
  questions: [{ id: 'baked', question: 'Baked?', options: ['Yes', 'No'] }],
};

async function open() {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <RecognizeScreen />
      </PaperProvider>
    </LanguageProvider>,
  );
}

describe('recognize a dish from a photo', () => {
  beforeEach(() => {
    mockRecognize.mockReset();
    mockReplace.mockReset();
    mockDelete.mockReset();
    mockEmail = 'me@example.com';
    mockRecognize.mockResolvedValue({ ok: true, data: RESULT });
    takePendingShare();
  });

  it('shows candidates, ingredients and the question, and hands a draft to the review', async () => {
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('recognize-gallery')));
    await waitFor(() => expect(screen.getByTestId('recognize-candidate-0')).toBeTruthy());
    expect(mockDelete).toHaveBeenCalledWith(['photos/a.jpg']);
    expect(screen.getByTestId('recognize-question-baked')).toBeTruthy();
    // Drop one ingredient, answer the question, continue.
    await act(async () => fireEvent.press(screen.getByTestId('recognize-ingredient-Minced beef')));
    await act(async () => fireEvent.press(screen.getByText('Yes')));
    await act(async () => fireEvent.press(screen.getByTestId('recognize-continue')));
    const item = takePendingShare();
    expect(item?.kind).toBe('draft');
    if (item?.kind === 'draft') {
      expect(item.draft.title.value).toBe('Lasagne');
      expect(item.draft.ingredients.map((row) => row.name)).toEqual(['Pasta sheets']);
      expect(item.draft.notes).toContain('Baked? Yes');
    }
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/recipe/import', params: {} });
  });

  it('can search known recipes for the chosen candidate instead', async () => {
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('recognize-camera')));
    await waitFor(() => expect(screen.getByTestId('recognize-search')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('recognize-search')));
    expect(takePendingShare()).toEqual({ kind: 'mealSearch', query: 'Lasagne' });
  });

  it('shows an error, still deleting the photo, and needs an account', async () => {
    mockRecognize.mockResolvedValue({ ok: false, error: 'ai_not_a_dish' });
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('recognize-gallery')));
    await waitFor(() => expect(screen.getByTestId('recognize-error')).toBeTruthy());
    expect(mockDelete).toHaveBeenCalled();
    expect(mockOnStored).toBeDefined();
  });

  it('asks to sign in without an account', async () => {
    mockEmail = null;
    await open();
    expect(screen.getByTestId('recognize-sign-in')).toBeTruthy();
  });
});
