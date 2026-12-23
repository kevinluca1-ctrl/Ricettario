import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { parseDraft } from '@/features/import/draft';
import { ImportSourcePanel } from '@/features/import/components/ImportSourcePanel';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

function draft(description: string | null) {
  const result = parseDraft({
    title: { value: 'Spaghetti Carbonara' },
    description,
    language: 'de',
    steps: [{ text: 'Kochen.' }],
    source: { kind: 'url', url: 'https://eatsmarter.de/rezepte/x', name: 'EAT SMARTER' },
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}

const unplaced = { cuisine: null, course: null, tags: [] };

async function show(props: Partial<React.ComponentProps<typeof ImportSourcePanel>> = {}) {
  await initI18n('en');
  return render(
    <PaperProvider theme={lightTheme}>
      <ImportSourcePanel
        draft={draft('Schnelles Abendessen gefällig? Jetzt probieren!')}
        unplaced={unplaced}
        {...props}
      />
    </PaperProvider>,
  );
}

describe('import source panel', () => {
  it('keeps the website description under "Show the original"', async () => {
    await show();
    expect(screen.queryByText(/Schnelles Abendessen/)).toBeNull();
    await fireEvent.press(screen.getByTestId('import-toggle-original'));
    expect(screen.getByText(/Schnelles Abendessen/)).toBeTruthy();
  });

  it('offers the cover photo and reports the switch', async () => {
    const onUseCoverChange = jest.fn();
    await show({
      cover: {
        url: 'https://cdn.example.com/a.jpg',
        attribution: {
          source: 'import',
          license: null,
          licenseUrl: null,
          author: 'EAT SMARTER',
          sourceUrl: null,
        },
      },
      onUseCoverChange,
    });
    expect(screen.getByText(/Photo from EAT SMARTER/)).toBeTruthy();
    await fireEvent(screen.getByTestId('import-cover-switch'), 'valueChange', true);
    expect(onUseCoverChange).toHaveBeenCalledWith(true);
  });

  it('offers the translation, shows an error, and a note when done', async () => {
    const onTranslate = jest.fn();
    const view = await show({
      translate: { language: 'en', status: 'idle', error: 'ai_sign_in', onTranslate },
    });
    await fireEvent.press(screen.getByTestId('import-translate-button'));
    expect(onTranslate).toHaveBeenCalled();
    expect(screen.getByText('Translate to English with AI')).toBeTruthy();
    expect(screen.getByTestId('import-translate-error')).toBeTruthy();
    await view.rerender(
      <PaperProvider theme={lightTheme}>
        <ImportSourcePanel
          draft={draft(null)}
          unplaced={unplaced}
          translate={{ language: 'en', status: 'done', error: null, onTranslate }}
        />
      </PaperProvider>,
    );
    expect(screen.getByTestId('import-translated')).toBeTruthy();
    expect(screen.queryByTestId('import-translate-button')).toBeNull();
  });

  it('offers step photos only when the page has some, and reports the switch', async () => {
    const onUseStepPhotosChange = jest.fn();
    const { unmount } = await show();
    expect(screen.queryByTestId('import-step-photos')).toBeNull();
    unmount();
    await show({
      stepPhotos: [
        { url: 'https://x.org/a_strip_1-2.jpg', photos: 2 },
        { url: 'https://x.org/b.jpg', photos: 1 },
      ],
      onUseStepPhotosChange,
    });
    expect(screen.getByText('Also use the step photos (3)')).toBeTruthy();
    expect(screen.getByTestId('import-step-photos-preview')).toBeTruthy();
    await fireEvent(screen.getByTestId('import-step-photos-switch'), 'valueChange', true);
    expect(onUseStepPhotosChange).toHaveBeenCalledWith(true);
  });
});
