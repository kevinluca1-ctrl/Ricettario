import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { PaperProvider } from 'react-native-paper';

import GuideScreen from '../../app/guide';
import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { GuideBar } from '@/features/guide/GuideBar';
import { GuideCard } from '@/features/guide/GuideCard';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import {
  resetGuide,
  startChapter,
  stopGuide,
  useAiPaused,
  useGuideFact,
} from '@/features/guide/store';
import { HelpButton } from '@/features/help/HelpButton';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { SETTING_KEYS } from '@/lib/storage';
import { lightTheme } from '@/theme';

let mockPath = '/';
const mockWatchers = new Set<() => void>();
/** The user goes to another screen. */
const goTo = (path: string) =>
  act(async () => {
    mockPath = path;
    for (const watcher of mockWatchers) watcher();
  });
const mockGo = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (href: string) => mockGo(href),
    navigate: (href: string) => mockGo(href),
    dismissTo: (href: string) => mockGo(href),
  },
  usePathname: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (watcher) => {
        mockWatchers.add(watcher);
        return () => mockWatchers.delete(watcher);
      },
      () => mockPath,
    ),
}));

let db: AppDb;
const tree = (node: ReactNode) => (
  <LanguageProvider initialPreference="en" initialLanguage="en">
    <PreferencesProvider>
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
      </PaperProvider>
    </PreferencesProvider>
  </LanguageProvider>
);
const press = (id: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(id));
  });

beforeEach(async () => {
  await AsyncStorage.clear();
  await initI18n('en');
  resetGuide();
  mockPath = '/';
  mockGo.mockClear();
  db = await createTestDb();
});

it('says what to do, marks the control, and goes on with the user', async () => {
  const screens = (
    <>
      <GuideTarget at="recipe.plus" shape="fab">
        <></>
      </GuideTarget>
      <GuideBar />
    </>
  );
  await render(tree(screens));
  expect(screen.queryByTestId('guide-bar')).toBeNull();
  await act(async () => startChapter('recipe'));
  expect(screen.getByTestId('guide-now')).toHaveTextContent(/big plus/);
  expect(screen.getByTestId('guide-ring')).toBeTruthy();

  await goTo('/recipe/import');
  expect(screen.getByTestId('guide-now')).toHaveTextContent(/Write it yourself/);
  expect(screen.queryByTestId('guide-ring')).toBeNull();
});

it('leads back to the start of a chapter and can be closed', async () => {
  mockPath = '/settings';
  await render(tree(<GuideBar />));
  await act(async () => startChapter('pantry'));
  await press('guide-take-me');
  expect(mockGo).toHaveBeenLastCalledWith('/pantry');
  await press('guide-close');
  expect(screen.queryByTestId('guide-bar')).toBeNull();
});

it('remembers a finished chapter and offers the next one', async () => {
  mockPath = '/settings/data';
  const Made = () => {
    useGuideFact('exported', true);
    return null;
  };
  const page = (made: boolean) =>
    tree(
      <>
        <GuideBar />
        {made ? <Made /> : null}
      </>,
    );
  const view = await render(page(false));
  await act(async () => startChapter('backup'));
  // Looking at the page is not a backup yet.
  expect(screen.queryByText('Well done!')).toBeNull();
  await view.rerender(page(true));
  expect(screen.getByText('Well done!')).toBeTruthy();
  expect(await AsyncStorage.getItem(SETTING_KEYS.guideDone)).toBe('backup');
  // Going on by oneself does not undo it.
  await goTo('/');
  expect(screen.getByText('Well done!')).toBeTruthy();
  await press('guide-next');
  expect(screen.getByTestId('guide-now')).toHaveTextContent(/big plus/);
});

it('lists the first steps and ticks what was done without the guide', async () => {
  createRecipe(db, { title: 'Pesto' });
  await render(tree(<GuideScreen />));
  expect(screen.getByTestId('guide-count')).toHaveTextContent('1 of 5 done');
  await press('guide-shopping');
  expect(mockGo).toHaveBeenLastCalledWith('/pantry');
});

it('the card on the start screen can be put away for good', async () => {
  await render(tree(<GuideCard />));
  await press('guide-card-hide');
  expect(screen.queryByTestId('guide-card')).toBeNull();
  expect(await AsyncStorage.getItem(SETTING_KEYS.guideHidden)).toBe('true');
});

it('a question mark explains the screen and can start the guide', async () => {
  await render(tree(<HelpButton topic="pantry" />));
  await press('help-pantry');
  expect(screen.getByText(/use-by date/)).toBeTruthy();
  await press('help-show');
  expect(mockGo).toHaveBeenLastCalledWith('/pantry');
});

// Seen on the phone: signed in, the lesson about writing a recipe was full of AI offers.
it('keeps the AI quiet during a lesson about the basics, and only then', async () => {
  const seen: boolean[] = [];
  const Offer = () => {
    seen.push(useAiPaused());
    return null;
  };
  await render(tree(<Offer />));
  await act(async () => startChapter('recipe'));
  await act(async () => startChapter('aiDraft'));
  await act(async () => startChapter('pantry'));
  await act(async () => stopGuide());
  expect(seen).toEqual([false, true, false, true, false]);
});

it('says in an open window what to do, and an optional step can be skipped', async () => {
  const Window = () => {
    useGuideFact('form', { ingredients: 1, steps: 0 });
    useGuideFact('title', 'Scrambled eggs');
    return <GuideHint at="recipe.more" />;
  };
  await render(
    tree(
      <>
        <Window />
        <GuideBar />
      </>,
    ),
  );
  await act(async () => startChapter('recipe'));
  await waitFor(() => expect(screen.getByTestId('guide-hint')).toBeTruthy());
  expect(screen.getByTestId('guide-hint')).toHaveTextContent(/type "Butter".* 10 grams/);
  expect(screen.getByTestId('guide-now')).toHaveTextContent(/"Add ingredient"/);
  await act(async () => fireEvent.press(screen.getAllByTestId('guide-skip')[0]!));
  expect(screen.getByTestId('guide-now')).toHaveTextContent(/"Add step"/);
});
