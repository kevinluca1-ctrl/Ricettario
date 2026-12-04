import { act, render } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, type ComponentProps, type ReactNode } from 'react';

import { StaticDatabaseProvider, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { createRecipe, getRecipe, setFavorite } from '@/db/repositories/recipes';
import { findOrCreateTerm } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';

type Navigation = NonNullable<ComponentProps<typeof NavigationContext.Provider>['value']>;

/** Minimal navigation object: focus can be toggled and emits "focus". */
function fakeNavigation() {
  let focused = true;
  const focusListeners = new Set<() => void>();
  const navigation = {
    isFocused: () => focused,
    addListener: (event: string, listener: () => void) => {
      if (event === 'focus') focusListeners.add(listener);
      return () => focusListeners.delete(listener);
    },
  };
  return {
    value: navigation as unknown as Navigation,
    blur: () => {
      focused = false;
    },
    focus: () => {
      focused = true;
      for (const listener of focusListeners) listener();
    },
  };
}

describe('useDbQuery invalidation', () => {
  let db: AppDb;
  let recipeId: string;
  let reads: number;
  let mutate: ReturnType<typeof useDbMutation>;

  function Probe({ id }: { id: string }) {
    mutate = useDbMutation();
    useDbQuery(
      useCallback(
        (database: AppDb) => {
          reads += 1;
          return getRecipe(database, id);
        },
        [id],
      ),
    );
    return null;
  }

  function renderProbe(wrap: (children: ReactNode) => ReactNode = (children) => children) {
    return render(
      <StaticDatabaseProvider db={db}>{wrap(<Probe id={recipeId} />)}</StaticDatabaseProvider>,
    );
  }

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    recipeId = createRecipe(db, { title: 'Culurgiones' });
    reads = 0;
  });

  it('re-runs after a write to a table it read', async () => {
    await renderProbe();
    const before = reads;
    await act(() => mutate((database) => setFavorite(database, recipeId, true)));
    expect(reads).toBe(before + 1);
  });

  it('does not re-run after a write to an unrelated table', async () => {
    await renderProbe();
    const before = reads;
    await act(() => mutate((database) => findOrCreateTerm(database, 'tag', 'Nonna pina', 'en')));
    expect(reads).toBe(before);
  });

  it('waits while its screen is hidden and catches up on focus', async () => {
    const navigation = fakeNavigation();
    await renderProbe((children) => (
      <NavigationContext.Provider value={navigation.value}>{children}</NavigationContext.Provider>
    ));
    const before = reads;
    navigation.blur();
    await act(() => mutate((database) => setFavorite(database, recipeId, true)));
    expect(reads).toBe(before);
    await act(() => navigation.focus());
    expect(reads).toBe(before + 1);
  });

  it('picks up writes made outside a mutation', async () => {
    await renderProbe();
    const before = reads;
    await act(async () => {
      setFavorite(db, recipeId, true);
      await Promise.resolve();
    });
    expect(reads).toBe(before + 1);
  });
});
