import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RecipeDetailScreen from '../../app/recipe/[id]/index';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { createVariant, getVariantGroup } from '@/db/repositories/variants';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockParams: Record<string, string> = {};
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), setParams: (p: unknown) => mockSetParams(p) },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
}));

const metrics = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
let db: AppDb;
const show = async (id: string) => {
  mockParams = { id };
  await initI18n('en');
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LanguageProvider initialPreference="en" initialLanguage="en">
        <PreferencesProvider>
          <PaperProvider theme={lightTheme}>
            <StaticDatabaseProvider db={db}>
              <RecipeDetailScreen />
            </StaticDatabaseProvider>
          </PaperProvider>
        </PreferencesProvider>
      </LanguageProvider>
    </SafeAreaProvider>,
  );
};

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  mockSetParams.mockReset();
});

it('shows the original and its variants under the title and switches between them', async () => {
  const parent = createRecipe(db, { title: 'Tiramisu' });
  const child = createVariant(db, parent, {
    variantType: 'regional',
    title: 'Tiramisu della tradizione',
    variantSummary: 'with Marsala',
  });
  await show(child);
  expect(screen.getByTestId('variant-strip')).toBeTruthy();
  expect(screen.getByTestId(`variant-${child}`)).toBeChecked();
  expect(screen.getByTestId(`variant-${parent}`)).not.toBeChecked();
  expect(screen.getByTestId('variant-difference')).toHaveTextContent(
    'Different here: with Marsala',
  );
  await act(async () => fireEvent.press(screen.getByTestId(`variant-${parent}`)));
  expect(mockSetParams).toHaveBeenCalledWith({ id: parent, share: undefined });
});

it('shows no strip for a recipe without variants', async () => {
  await show(createRecipe(db, { title: 'Tiramisu' }));
  expect(screen.queryByTestId('variant-strip')).toBeNull();
});

describe('main recipe', () => {
  const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
  const mainOf = (id: string) =>
    getVariantGroup(db, id, { language: 'en', first: 'translated' })[0]?.id;
  const pair = () => {
    const parent = createRecipe(db, { title: 'Tiramisu' });
    const child = createVariant(db, parent, {
      variantType: 'personal',
      title: 'Tiramisu with berries',
      variantSummary: null,
    });
    return { parent, child };
  };

  it('makes the open variant the main recipe, with a way back', async () => {
    const { parent, child } = pair();
    await show(child);
    await press('recipe-menu');
    await press('menu-make-main');
    expect(mainOf(parent)).toBe(child);
    expect(screen.getByText('Tiramisu with berries is now the main recipe.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Undo')));
    expect(mainOf(parent)).toBe(parent);
  });

  it('lets the main recipe hand over to one of its variants', async () => {
    const { parent, child } = pair();
    await show(parent);
    await press('recipe-menu');
    await press('menu-choose-main');
    expect(screen.getByTestId(`main-${parent}`)).toBeChecked();
    await press(`main-${child}`);
    expect(mainOf(parent)).toBe(child);
  });

  it('offers neither for a recipe without variants', async () => {
    await show(createRecipe(db, { title: 'Tiramisu' }));
    await press('recipe-menu');
    expect(screen.queryByTestId('menu-make-main')).toBeNull();
    expect(screen.queryByTestId('menu-choose-main')).toBeNull();
  });
});
