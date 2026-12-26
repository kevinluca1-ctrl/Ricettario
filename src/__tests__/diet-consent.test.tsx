// Diet and allergies can say something about health: they go to the AI only after a yes
// (docs/adr/0035). Every place that could send them is tried here.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import ImportRecipeScreen from '../../app/recipe/import';
import NewRecipeScreen from '../../app/recipe/new';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { IdeasCard } from '@/features/discover/components/IdeasCard';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { readPersonalSettings } from '@/features/preferences/personal';
import { OnlineSettings } from '@/features/settings/OnlineSettings';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

const mockCompose = jest.fn();
const mockIdeas = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/features/recipes/components/ReorderSheet', () => ({ ReorderSheet: () => null }));
jest.mock('@/features/account/AccountSection', () => ({ AccountSection: () => null }));
jest.mock('@/features/account/useAccount', () => ({
  useAccount: () => ({ configured: true, email: 'me@example.com', ready: true }),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  composeWithAi: (...args: unknown[]) => mockCompose(...args),
  suggestIdeasWithAi: (...args: unknown[]) => mockIdeas(...args),
}));
jest.mock('@/features/import/ai/mealDbClient', () => ({ searchMeals: jest.fn() }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: jest.fn(), push: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: { headerRight?: () => unknown } }) =>
      options.headerRight?.() ?? null,
  },
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: () => undefined,
}));

const IDEA = { name: 'Risotto', why: 'Quick.', uses: ['Rice'], missing: [] };
const NOTHING = { diets: [], without: [] };
const PROFILE = { diets: ['Vegetarian'], without: ['Milk'] };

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
const answer = () => AsyncStorage.getItem(SETTING_KEYS.aiDietConsent);

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(SETTING_KEYS.dietProfile, 'vegetarian');
  await AsyncStorage.setItem(SETTING_KEYS.avoidAllergens, 'milk');
  db = await createTestDb();
  runSeed(db);
  mockParams = { title: 'Pasta' };
  mockCompose.mockReset().mockResolvedValue({ ok: false, error: 'network' });
  mockIdeas.mockReset().mockResolvedValue({ ok: true, data: [IDEA] });
});

/** Every way diet and allergies could leave the phone. */
const PLACES = [
  {
    place: 'a full draft',
    sent: mockCompose,
    ask: async () => {
      await show(<ImportRecipeScreen />);
      await press('start-draft');
      await press('draft-write');
    },
  },
  {
    place: 'the gaps of a form',
    sent: mockCompose,
    ask: async () => {
      await show(<NewRecipeScreen />);
      await press('fill-gaps');
    },
  },
  {
    place: 'ideas for tonight',
    sent: mockIdeas,
    ask: async () => {
      await show(<IdeasCard foods={['Rice']} known={[]} />);
      await press('ideas-ask');
    },
  },
];

describe.each(PLACES)('diet and allergies for $place', ({ ask, sent }) => {
  it('are not sent before the question is answered, and it says what would be sent', async () => {
    await ask();
    expect(screen.getByTestId('diet-consent')).toBeTruthy();
    expect(screen.getByTestId('diet-consent-list')).toHaveTextContent(/Vegetarian, without Milk/);
    expect(sent).not.toHaveBeenCalled();
    expect(await answer()).toBeNull();
  });

  it('go along after a yes, which is kept', async () => {
    await ask();
    await press('diet-consent-yes');
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith(expect.objectContaining(PROFILE));
    expect(await answer()).toBe('yes');
    await waitFor(() => expect(screen.queryByTestId('diet-consent')).toBeNull());
  });

  it('stay on the phone after a no, and the AI answers all the same', async () => {
    await ask();
    await press('diet-consent-no');
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith(expect.objectContaining(NOTHING));
    expect(await answer()).toBe('no');
  });

  it('are not asked about again once answered', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.aiDietConsent, 'no');
    await ask();
    expect(screen.queryByTestId('diet-consent')).toBeNull();
    expect(sent).toHaveBeenCalledWith(expect.objectContaining(NOTHING));
  });

  it('need no question when there are none', async () => {
    await AsyncStorage.multiRemove([SETTING_KEYS.dietProfile, SETTING_KEYS.avoidAllergens]);
    await ask();
    expect(screen.queryByTestId('diet-consent')).toBeNull();
    expect(sent).toHaveBeenCalledWith(expect.objectContaining(NOTHING));
    expect(await answer()).toBeNull();
  });

  it('closing the question sends nothing and decides nothing', async () => {
    await ask();
    await press('diet-consent-backdrop');
    await waitFor(() => expect(screen.queryByTestId('diet-consent')).toBeNull());
    expect(sent).not.toHaveBeenCalled();
    expect(await answer()).toBeNull();
  });
});

describe('the switch of a draft', () => {
  it('needs no question while it is off', async () => {
    await show(<ImportRecipeScreen />);
    await press('start-draft');
    await act(async () => fireEvent(screen.getByTestId('draft-profile'), 'valueChange', false));
    await press('draft-write');
    expect(screen.queryByTestId('diet-consent')).toBeNull();
    expect(mockCompose).toHaveBeenCalledWith(expect.objectContaining(NOTHING));
  });

  it('is off after a no, and switching it on asks again', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.aiDietConsent, 'no');
    await show(<ImportRecipeScreen />);
    await press('start-draft');
    expect(screen.getByTestId('draft-profile').props.value).toBe(false);
    await act(async () => fireEvent(screen.getByTestId('draft-profile'), 'valueChange', true));
    expect(screen.getByTestId('diet-consent')).toBeTruthy();
    await press('diet-consent-yes');
    expect(mockCompose).not.toHaveBeenCalled();
    expect(screen.getByTestId('draft-profile').props.value).toBe(true);
    await press('draft-write');
    expect(mockCompose).toHaveBeenCalledWith(expect.objectContaining(PROFILE));
  });
});

describe('the ideas', () => {
  it('say that they may not fit when the diet stays on the phone', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.aiDietConsent, 'no');
    await show(<IdeasCard foods={['Rice']} known={[]} />);
    expect(screen.getByTestId('ideas-unfit')).toBeTruthy();
    await press('ideas-ask');
    await waitFor(() => expect(screen.getByTestId('idea-0')).toBeTruthy());
    expect(screen.getByTestId('ideas-unfit')).toBeTruthy();
  });

  it('do not say so when the diet goes along or there is none', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.aiDietConsent, 'yes');
    await show(<IdeasCard foods={['Rice']} known={[]} />);
    expect(screen.queryByTestId('ideas-unfit')).toBeNull();
  });
});

describe('the answer', () => {
  it('can be changed in Settings', async () => {
    await show(<OnlineSettings />);
    const toggle = () => screen.getByTestId('toggle-ai-diet');
    expect(toggle().props.value).toBe(false);
    await act(async () => fireEvent(toggle(), 'valueChange', true));
    expect(await answer()).toBe('yes');
    await act(async () => fireEvent(toggle(), 'valueChange', false));
    expect(await answer()).toBe('no');
  });

  it('does not travel in a backup: another phone asks again', async () => {
    await AsyncStorage.setItem(SETTING_KEYS.aiDietConsent, 'yes');
    const kept = await readPersonalSettings();
    expect(kept).toMatchObject({ dietProfile: 'vegetarian', avoidAllergens: 'milk' });
    expect(Object.keys(kept)).not.toContain('aiDietConsent');
  });
});
