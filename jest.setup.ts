// FlashList measures layout natively; this gives it a fixed viewport in Jest.
import '@shopify/flash-list/jestSetup';
import 'react-native-gesture-handler/jestSetup';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// Reanimated and Worklets need their native runtime; the packages ship Jest mocks.
// Reanimated 4.7 resolves its native initializer under jest-expo, which asks the JS
// fallback module for a CSS event handler it does not have: make that call a no-op.
jest.mock('react-native-worklets', () =>
  jest.requireActual<object>('react-native-worklets/src/mock'),
);
jest.mock('react-native-reanimated/src/css/native/proxy', () => ({
  ...jest.requireActual<object>('react-native-reanimated/src/css/native/proxy'),
  setCSSEventHandler: () => undefined,
}));
jest.mock('react-native-reanimated', () =>
  jest.requireActual<object>('react-native-reanimated/mock'),
);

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
