import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { NavigationContext } from 'expo-router/react-navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { ErrorScreen } from '@/components/ErrorScreen';
import { spacing } from '@/theme';
import { trackerFor, type ChangeTracker } from './changes';
import { openAppDatabase, safetyCopy } from './client';
import migrations from './migrations/migrations';
import { ensureRecipeFacts } from './repositories/derived';
import { linkKnownFoods } from './repositories/pantry';
import { foodResolver } from './repositories/spellings';
import { runSeed } from './seed';
import type { AppDb } from './types';
import { needsUpgrade, upgradeDatabase, UpgradeError } from './upgrade';

type DatabaseContextValue = {
  db: AppDb;
  tracker: ChangeTracker;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

type State = { status: 'working' } | { status: 'ready' } | { status: 'failed'; error: Error };

/**
 * Opens the database and brings it to the version this app needs, without the user doing
 * anything (upgrade.ts). Nothing else of the app runs before that is done.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const db = useMemo(() => openAppDatabase(), []);
  const [converting] = useState(() => isConverting(db));
  const [state, setState] = useState<State>({ status: 'working' });
  const [attempt, setAttempt] = useState(0);
  const value = useMemo(() => contextFor(db), [db]);

  useEffect(() => {
    let current = true;
    const update = async () => {
      // One frame for the message: the work itself keeps the screen busy.
      if (converting) await new Promise((resolve) => setTimeout(resolve, 50));
      if (!current) return;
      try {
        await upgradeDatabase(db, {
          migrate: () => migrate(db, migrations),
          seed: () => seedDatabase(db),
          copy: safetyCopy(db),
        });
        if (current) setState({ status: 'ready' });
      } catch (error) {
        const failure = error instanceof Error ? error : new Error(String(error));
        if (current) setState({ status: 'failed', error: failure });
      }
    };
    void update();
    return () => {
      current = false;
    };
  }, [attempt, converting, db]);

  if (state.status === 'failed') {
    return (
      <DatabaseError
        error={state.error}
        onRetry={() => {
          setState({ status: 'working' });
          setAttempt((count) => count + 1);
        }}
      />
    );
  }
  if (state.status === 'working') return converting ? <Converting /> : null;
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

function isConverting(db: AppDb): boolean {
  try {
    return needsUpgrade(db);
  } catch {
    // The update reports what is wrong.
    return false;
  }
}

/** Provides an already prepared database, e.g. an in-memory one in tests. */
export function StaticDatabaseProvider({ db, children }: { db: AppDb; children: ReactNode }) {
  const value = useMemo(() => contextFor(db), [db]);
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

function contextFor(db: AppDb): DatabaseContextValue {
  const tracker = trackerFor(db);
  if (!tracker) throw new Error('Open databases with openAppDatabase or createTestDb');
  return { db, tracker };
}

function seedDatabase(db: AppDb): void {
  if (runSeed(db)) linkKnownFoods(db, foodResolver(db));
  // Backfill, and rebuild after new seed data or engine changes.
  ensureRecipeFacts(db);
}

/** Shown once after an app update, while the recipes are converted. */
function Converting() {
  const { t } = useTranslation();
  return (
    <View style={styles.converting} testID="database-converting">
      <ActivityIndicator />
      <Text variant="bodyLarge" style={styles.convertingText}>
        {t('database.converting')}
      </Text>
    </View>
  );
}

function DatabaseError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useTranslation();
  const updating = error instanceof UpgradeError;
  return (
    <ErrorScreen
      title={t(updating ? 'database.updateTitle' : 'database.errorTitle')}
      body={t(updating ? 'database.updateBody' : 'database.errorBody')}
      message={error.message}
      onRetry={onRetry}
    />
  );
}

const styles = StyleSheet.create({
  converting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  convertingText: { textAlign: 'center', paddingHorizontal: spacing.xl },
});

function useDatabaseContext(): DatabaseContextValue {
  const context = useContext(DatabaseContext);
  if (!context) throw new Error('Database hooks must be used inside DatabaseProvider');
  return context;
}

export function useDb(): AppDb {
  return useDatabaseContext().db;
}

/**
 * Runs a synchronous repository read. It re-runs only when a table it read changes,
 * and only while its screen is focused; a hidden screen catches up when it is shown
 * again. It also re-runs when `query` changes: wrap it in `useCallback`.
 */
export function useDbQuery<T>(query: (db: AppDb) => T): T {
  const { db, tracker } = useDatabaseContext();
  const [revision, refresh] = useRevision();
  const result = useMemo(
    () => tracker.track(() => query(db)),
    // `revision` is the refresh signal, not an input of the read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, query, tracker, revision],
  );
  useRefreshWhenStale(tracker, result, refresh);
  return result.value;
}

/**
 * Like `useDbQuery`, but every caller with the same key shares one result until a
 * table it read changes. For reference data that many screens and dialogs need
 * (terms, places, themes, ingredients, diet definitions). `query` must not depend on
 * anything but the database.
 */
export function useCatalogQuery<T>(key: string, query: (db: AppDb) => T): T {
  const { db, tracker } = useDatabaseContext();
  const [revision, refresh] = useRevision();
  const result = useMemo(
    () => tracker.cached(key, () => query(db)),
    // The key identifies the query, so a new closure each render does not matter;
    // `revision` is the refresh signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, key, tracker, revision],
  );
  useRefreshWhenStale(tracker, result, refresh);
  return result.value;
}

function useRevision(): [number, () => void] {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((r) => r + 1), []);
  return [revision, refresh];
}

/** Calls `refresh` when a table `result` read changes while the screen is focused. */
function useRefreshWhenStale(
  tracker: ChangeTracker,
  result: { tables: ReadonlySet<string>; computedAt: number },
  refresh: () => void,
): void {
  const latest = useRef(result);
  const focus = useScreenFocus();

  useEffect(() => {
    latest.current = result;
  });

  useEffect(() => {
    const refreshIfStale = () => {
      if (focus.isFocused() && tracker.isStale(latest.current)) refresh();
    };
    const unsubscribeChanges = tracker.subscribe(refreshIfStale);
    const unsubscribeFocus = focus.onFocus(refreshIfStale);
    // A write may have happened between rendering and subscribing.
    refreshIfStale();
    return () => {
      unsubscribeChanges();
      unsubscribeFocus();
    };
  }, [tracker, focus, refresh]);
}

type ScreenFocus = {
  isFocused: () => boolean;
  onFocus: (listener: () => void) => () => void;
};

const ALWAYS_FOCUSED: ScreenFocus = { isFocused: () => true, onFocus: () => () => {} };

/** Focus of the enclosing screen; outside a navigator (tests, portals) it is always focused. */
function useScreenFocus(): ScreenFocus {
  const navigation = useContext(NavigationContext);
  return useMemo(() => {
    if (!navigation) return ALWAYS_FOCUSED;
    return {
      isFocused: () => navigation.isFocused(),
      onFocus: (listener) => navigation.addListener('focus', listener),
    };
  }, [navigation]);
}

/** Tells every `useDbQuery` that all tables changed, e.g. after an async restore. */
export function useDbRefresh(): () => void {
  const { tracker } = useDatabaseContext();
  return useCallback(() => {
    tracker.markAllChanged();
    tracker.flush();
  }, [tracker]);
}

/** Wraps a write so queries that read the written tables refresh right afterwards. */
export function useDbMutation() {
  const { db, tracker } = useDatabaseContext();
  return useCallback(
    <T,>(mutation: (db: AppDb) => T): T => {
      try {
        return mutation(db);
      } finally {
        tracker.flush();
      }
    },
    [db, tracker],
  );
}
