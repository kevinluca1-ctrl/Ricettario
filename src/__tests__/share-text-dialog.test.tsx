import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { ShareTextDialog } from '@/features/export/components/ShareTextDialog';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe, type RecipeDetail } from '@/db/repositories/recipes';
import {
  listTranslations,
  saveTranslation,
  type TranslationRow,
} from '@/db/repositories/translations';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { availableLanguages, type RecipeView } from '@/features/translation/useRecipeView';
import { initI18n, isLanguage } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { lightTheme } from '@/theme';

function viewOf(
  detail: RecipeDetail,
  translations: TranslationRow[] = [],
): RecipeView & { detail: RecipeDetail } {
  const original = isLanguage(detail.recipe.languageOriginal)
    ? detail.recipe.languageOriginal
    : null;
  return {
    detail,
    shown: detail,
    language: original,
    current: null,
    original,
    languages: availableLanguages(detail, translations),
    translations,
    choose: jest.fn(),
  };
}

describe('share as text', () => {
  it('shares the recipe in the chosen language, scaled to the servings', async () => {
    const db = await createTestDb();
    runSeed(db);
    const id = createRecipe(db, {
      title: 'Pancakes',
      servingsBase: 2,
      cookMin: 15,
      ingredients: [
        { rawText: 'Mehl', ingredientId: 'flour_00', quantity: 100, unit: 'g' },
        { rawText: 'Milch', quantity: 200, unit: 'ml' },
      ],
      steps: [{ text: 'Mix and fry.' }],
    });
    const detail = getRecipe(db, id)!;
    const share = jest.fn().mockResolvedValue(undefined);
    await initI18n('en');
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <PreferencesProvider>
              <ShareTextDialog
                visible
                view={viewOf(detail)}
                onTranslate={jest.fn()}
                servings={4}
                nutritionInputs={[]}
                family={null}
                onDismiss={jest.fn()}
                share={share}
              />
            </PreferencesProvider>
          </StaticDatabaseProvider>
        </PaperProvider>
      </LanguageProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-language-de'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-text-send'));
    });
    const message = share.mock.calls[0]?.[0] as string;
    expect(message).toContain('*🍽 Pancakes*');
    expect(message).toContain('_4 Portionen · 15 Min._');
    expect(message).toContain('*Zutaten*');
    expect(message).toContain('• 200 g Mehl');
    expect(message).toContain('• 400 ml Milch');
    expect(message).toContain('1. Mix and fry.');
    expect(message).toContain('_Erstellt mit Ricettario_');
  });

  it('creates the PDF page in the chosen look, colour and language', async () => {
    const db = await createTestDb();
    runSeed(db);
    const id = createRecipe(db, {
      title: 'Soup',
      ingredients: [{ rawText: 'Wasser', quantity: 1, unit: 'l' }],
    });
    const detail = getRecipe(db, id)!;
    const makePdf = jest.fn().mockResolvedValue(undefined);
    await initI18n('en');
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <PreferencesProvider>
              <ShareTextDialog
                visible
                view={viewOf(detail)}
                onTranslate={jest.fn()}
                servings={detail.recipe.servingsBase}
                nutritionInputs={[]}
                family={null}
                onDismiss={jest.fn()}
                makePdf={makePdf}
              />
            </PreferencesProvider>
          </StaticDatabaseProvider>
        </PaperProvider>
      </LanguageProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-format-pdf'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pdf-theme-modern'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('pdf-color-1'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-file'));
    });
    const [html, title] = makePdf.mock.calls[0] as [string, string];
    expect(title).toBe('Soup');
    expect(html).toContain('<h1>Soup</h1>');
    expect(html).toContain('#8a3b12');
    expect(html).toContain('Helvetica');
    expect(html).not.toContain('<img');
  });

  it('shares the translated recipe, and says when a language has none', async () => {
    const db = await createTestDb();
    runSeed(db);
    const id = createRecipe(
      db,
      {
        title: 'Pancakes',
        ingredients: [{ rawText: 'Milk', quantity: 200, unit: 'ml' }],
        steps: [{ text: 'Fry for 5 minutes.' }],
      },
      { languageOriginal: 'en' },
    );
    saveTranslation(db, id, 'de', {
      texts: {
        Pancakes: 'Pfannkuchen',
        Milk: 'Milch',
        'Fry for 5 minutes.': '5 Minuten braten.',
      },
      fromAi: true,
    });
    const share = jest.fn().mockResolvedValue(undefined);
    const onTranslate = jest.fn();
    await initI18n('en');
    await render(
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>
            <PreferencesProvider>
              <ShareTextDialog
                visible
                view={viewOf(getRecipe(db, id)!, listTranslations(db, id))}
                servings={4}
                nutritionInputs={[]}
                family={null}
                onDismiss={jest.fn()}
                onTranslate={onTranslate}
                share={share}
              />
            </PreferencesProvider>
          </StaticDatabaseProvider>
        </PaperProvider>
      </LanguageProvider>,
    );
    const press = async (testID: string) =>
      act(async () => fireEvent.press(screen.getByTestId(testID)));
    expect(screen.queryByTestId('share-not-translated')).toBeNull();
    await press('share-language-it');
    expect(screen.getByText(/only available in English/)).toBeTruthy();
    await press('share-translate');
    expect(onTranslate).toHaveBeenCalledWith('it');

    await press('share-language-de');
    expect(screen.queryByTestId('share-not-translated')).toBeNull();
    await press('share-text-send');
    const message = share.mock.calls[0]?.[0] as string;
    expect(message).toContain('*🍽 Pfannkuchen*');
    expect(message).toContain('• 200 ml Milch');
    expect(message).toContain('1. 5 Minuten braten.');
    expect(message).not.toContain('Fry');
  });
});
