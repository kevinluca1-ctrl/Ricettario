import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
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
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { trackerFor, type ChangeTracker } from './changes';
import { openAppDatabase } from './client';
import migrations from './migrations/migrations';
import { ensureRecipeFacts } from './repositories/derived';
import { linkKnownFoods } from './repositories/pantry';
import { foodResolver } from './repositories/spellings';
import { runSeed } from './seed';
import type { AppDb } from './types';

type DatabaseContextValue = {
  db: AppDb;
  tracker: ChangeTracker;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const db = useMemo(() => openAppDatabase(), []);
  const migration = useMigrations(db, migrations);

  // Seeding is idempotent and synchronous, so it can run as soon as migrations succeed.
  const seed = useMemo(() => (migration.success ? trySeed(db) : null), [db, migration.success]);
  const value = useMemo(() => contextFor(db), [db]);

  const error = migration.error ?? seed?.error;
  if (error) return <DatabaseError error={error} />;
  if (!seed) return null;
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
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

function trySeed(db: AppDb): { error: Error | null } {
  try {
    if (runSeed(db)) linkKnownFoods(db, foodResolver(db));
    // Backfill, and rebuild after new seed data or engine changes.
    ensureRecipeFacts(db);
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

function DatabaseError({ error }: { error: Error }) {
  const { t } = useTranslation();
  return (
    <ScrollView contentContainerStyle={styles.error}>
      <Text variant="titleMedium">{t('database.errorTitle')}</Text>
      <Text variant="bodyMedium">{t('database.errorBody')}</Text>
      <Text variant="bodySmall" selectable>
        {error.message}
      </Text>
    </ScrollView>
  );
}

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

const styles = StyleSheet.create({
  error: { padding: spacing.md, gap: spacing.sm },
});
