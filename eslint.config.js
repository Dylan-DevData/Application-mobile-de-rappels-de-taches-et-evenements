const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  globalIgnores(['dist/*', 'node_modules/*', '.expo/*', 'coverage/*', 'android/*', 'ios/*']),
  {
    // Fichiers de test et de préparation de Jest : les globales jest/expect existent.
    files: ['jest.setup.js', '__tests__/**/*.ts', '__tests__/**/*.tsx'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        expect: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        beforeEach: 'readonly',
      },
    },
  },
]);
