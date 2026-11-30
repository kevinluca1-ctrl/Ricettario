import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { openAppDatabase } from './client';
import migrations from './migrations/migrations';
import { runSeed } from './seed';
import type { AppDb } from './types';

type DatabaseContextValue = {
  db: AppDb;
  /** Increases after every mutation, so queries re-run. */
  dataVersion: number;
  notifyChanged: () => void;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const db = useMemo(() => openAppDatabase(), []);
  const migration = useMigrations(db, migrations);
  const [dataVersion, setDataVersion] = useState(0);

  // Seeding is idempotent and synchronous, so it can run as soon as migrations succeed.
  const seed = useMemo(() => (migration.success ? trySeed(db) : null), [db, migration.success]);

  const notifyChanged = useCallback(() => setDataVersion((v) => v + 1), []);
  const value = useMemo(
    () => ({ db, dataVersion, notifyChanged }),
    [db, dataVersion, notifyChanged],
  );

  const error = migration.error ?? seed?.error;
  if (error) return <DatabaseError error={error} />;
  if (!seed) return null;
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

/** Provides an already prepared database, e.g. an in-memory one in tests. */
export function StaticDatabaseProvider({ db, children }: { db: AppDb; children: ReactNode }) {
  const [dataVersion, setDataVersion] = useState(0);
  const notifyChanged = useCallback(() => setDataVersion((v) => v + 1), []);
  const value = useMemo(
    () => ({ db, dataVersion, notifyChanged }),
    [db, dataVersion, notifyChanged],
  );
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

function trySeed(db: AppDb): { error: Error | null } {
  try {
    runSeed(db);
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
 * Runs a synchronous repository read. It re-runs after any mutation made through
 * `useDbMutation`, and whenever `query` changes: wrap it in `useCallback`.
 */
export function useDbQuery<T>(query: (db: AppDb) => T): T {
  const { db, dataVersion } = useDatabaseContext();
  // dataVersion is the refresh signal, not an input of the query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => query(db), [db, dataVersion, query]);
}

/** Tells every `useDbQuery` to re-run, e.g. after an async restore. */
export function useDbRefresh(): () => void {
  return useDatabaseContext().notifyChanged;
}

/** Wraps a write so every `useDbQuery` refreshes afterwards. */
export function useDbMutation() {
  const { db, notifyChanged } = useDatabaseContext();
  return useCallback(
    <T,>(mutation: (db: AppDb) => T): T => {
      try {
        return mutation(db);
      } finally {
        notifyChanged();
      }
    },
    [db, notifyChanged],
  );
}

const styles = StyleSheet.create({
  error: { padding: spacing.md, gap: spacing.sm },
});
