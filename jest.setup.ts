// FlashList measures layout natively; this gives it a fixed viewport in Jest.
import '@shopify/flash-list/jestSetup';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'de-DE', languageCode: 'de' }],
}));

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

// The native SQLite database does not exist in Jest. Tests use the in-memory sql.js
// database from `src/db/testing/testDb.ts` with `StaticDatabaseProvider` instead.
jest.mock('@/db/client', () => ({
  openAppDatabase: () => {
    throw new Error('Use createTestDb() and StaticDatabaseProvider in tests');
  },
}));
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ useMigrations: jest.fn() }));
