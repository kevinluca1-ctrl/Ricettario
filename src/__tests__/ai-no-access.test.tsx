// An account the owner has not approved (docs/adr/0033): every AI screen says so in place of its
// button, and nothing is sent by itself.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import GuideScreen from '../../app/guide';
import DictateStockScreen from '../../app/pantry/dictate';
import ReceiptScreen from '../../app/pantry/receipt';
import ShelfScreen from '../../app/pantry/shelf';
import DietScreen from '../../app/recipe/[id]/diet';
import FamilyScreen from '../../app/recipe/[id]/family';
import IllustrateScreen from '../../app/recipe/[id]/illustrate';
import OptimizeScreen from '../../app/recipe/[id]/optimize';
import TranslateScreen from '../../app/recipe/[id]/translate';
import ImportRecipeScreen from '../../app/recipe/import';
import RecognizeScreen from '../../app/recipe/recognize';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { IdeasCard } from '@/features/discover/components/IdeasCard';
import { LearnCard } from '@/features/discover/components/LearnCard';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { NameTranslationWatcher } from '@/features/translation/NameTranslationWatcher';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let mockBlocked: 'ai_no_access' | null = 'ai_no_access';
let mockReady = true;
const mockSearch = jest.fn();
const mockCalls: string[] = [];
let mockParams: Record<string, string> = {};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'guest@example.test', ready: true }),
}));
jest.mock('@/features/account/useAiAccess', () => ({
  useAiAccess: () => ({
    configured: true,
    ready: mockReady,
    open: mockBlocked === null,
    blocked: mockBlocked,
  }),
}));
// Any call to the AI is written down and answered like the server would.
jest.mock('@/features/import/ai/aiClient', () => {
  const real = jest.requireActual('@/features/import/ai/aiClient');
  const fake = (name: string) => async () => {
    mockCalls.push(name);
    return { ok: false, error: 'ai_no_access' };
  };
  return Object.fromEntries(
    Object.entries(real).map(([name, value]) => [
      name,
      name.endsWith('Ai') && typeof value === 'function' ? fake(name) : value,
    ]),
  );
});
jest.mock('@/features/import/ai/mealDbClient', () => ({
  searchMeals: (...args: unknown[]) => mockSearch(...args),
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
  useFocusEffect: () => undefined,
  router: { replace: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

let db: AppDb;

async function show(node: React.JSX.Element) {
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PreferencesProvider>
        <PaperProvider theme={lightTheme}>
          <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
        </PaperProvider>
      </PreferencesProvider>
    </LanguageProvider>,
  );
}
const press = async (testID: string) =>
  act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  mockBlocked = 'ai_no_access';
  mockReady = true;
  mockCalls.length = 0;
  mockSearch.mockReset();
  const id = createRecipe(
    db,
    {
      title: 'Soup',
      ingredients: [{ rawText: 'Moon root', quantity: 1 }],
      steps: [{ text: 'Cook.' }],
    },
    { languageOriginal: 'en' },
  );
  mockParams = { id, to: 'it' };
});

describe('an account without access to the AI', () => {
  it.each([
    ['receipt', <ReceiptScreen key="s" />, 'receipt-sign-in'],
    ['shelf', <ShelfScreen key="s" />, 'shelf-sign-in'],
    ['dictated stock', <DictateStockScreen key="s" />, 'dictate-sign-in'],
    ['dish on a photo', <RecognizeScreen key="s" />, 'recognize-sign-in'],
    ['diet variant', <DietScreen key="s" />, 'diet-sign-in'],
    ['dish family', <FamilyScreen key="s" />, 'family-sign-in'],
    ['step images', <IllustrateScreen key="s" />, 'illustrate-sign-in'],
    ['better method', <OptimizeScreen key="s" />, 'optimize-sign-in'],
    ['translation', <TranslateScreen key="s" />, 'translate-sign-in'],
    [
      'ideas',
      <IdeasCard key="s" foods={['Rice']} diets={[]} without={[]} known={[]} />,
      'ideas-sign-in',
    ],
  ])('is told so where it matters: %s', async (_name, node, hint) => {
    await show(node);
    expect(screen.getByTestId(`${hint}-no-access`)).toBeTruthy();
    expect(screen.queryByTestId(`${hint}-settings`)).toBeNull();
    expect(mockCalls).toEqual([]);
  });

  it('can still write the text about a dish by hand', async () => {
    await show(<LearnCard subject="dish" refId="carbonara" name="Carbonara" />);
    expect(screen.getByTestId('learn-own')).toBeTruthy();
    expect(screen.queryByTestId('learn-write')).toBeNull();
    expect(screen.queryByTestId('learn-sign-in')).toBeNull();
  });

  it('is not led through the lessons about the AI', async () => {
    await show(<GuideScreen />);
    expect(screen.getByTestId('guide-recipe')).toBeTruthy();
    expect(screen.queryByTestId('guide-aiDraft')).toBeNull();
  });

  it('finds recipes in TheMealDB, and none of their text goes to the AI', async () => {
    mockParams = {};
    mockSearch.mockResolvedValue({
      ok: true,
      meals: [
        {
          idMeal: '1',
          strMeal: 'Sample pie',
          strInstructions: 'Bake it.',
          strIngredient1: 'Flour',
          strMeasure1: '200g',
        },
      ],
    });
    await show(<ImportRecipeScreen />);
    await press('start-find');
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('import-meal-query'), 'sample pie'),
    );
    await press('import-meal-search');
    await waitFor(() => expect(screen.getByTestId('import-meal-1')).toBeTruthy());
    await press('import-meal-1');
    await waitFor(() => expect(screen.getByTestId('import-continue')).toBeTruthy());
    expect(mockCalls).toEqual([]);
  });
});

describe('names of new ingredients, translated by themselves', () => {
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));

  it('stay on the phone without access, and the app offers to type them', async () => {
    await show(<NameTranslationWatcher delay={1} />);
    await settle();
    expect(mockCalls).toEqual([]);
    expect(screen.getByText('Add them')).toBeTruthy();
  });

  it('wait until it is known whether the AI is open', async () => {
    mockBlocked = null;
    mockReady = false;
    await show(<NameTranslationWatcher delay={1} />);
    await settle();
    expect(mockCalls).toEqual([]);
  });

  it('go out once the AI is open', async () => {
    mockBlocked = null;
    await show(<NameTranslationWatcher delay={1} />);
    await waitFor(() => expect(mockCalls).toContain('translateWithAi'));
  });
});
