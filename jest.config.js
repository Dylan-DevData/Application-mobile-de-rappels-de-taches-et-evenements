/** Configuration Jest : preset jest-expo, alias @/, mocks globaux. */
module.exports = {
  preset: 'jest-expo',
  roots: ['__tests__'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // En tests, expo-sqlite est remplacé par un shim SQLite réel en mémoire
    // (better-sqlite3) : les repositories sont testés avec du vrai SQL.
    '^expo-sqlite$': '<rootDir>/__tests__/helpers/expoSqliteShim.ts',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|react-native-reanimated|react-native-gesture-handler|react-native-screens|react-native-safe-area-context|chrono-node|date-fns)',
  ],
  collectCoverageFrom: ['src/**/*.ts', 'src/**/*.tsx'],
};
