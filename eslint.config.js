// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');
const i18next = require('eslint-plugin-i18next');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*', 'web-build/*', '.expo/*', 'node_modules/*', 'supabase/functions/**'],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // The AI boundary (docs/adr/0002): only the two clients may call the Edge Function.
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    ignores: [
      'src/features/import/ai/aiClient.ts',
      'src/features/import/ai/mealDbClient.ts',
      '**/__tests__/**',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='invoke'][callee.object.property.name='functions']",
          message:
            'Call the AI function only through src/features/import/ai/aiClient.ts (ADR-0002).',
        },
      ],
    },
  },
  {
    // No hardcoded UI strings: every visible text goes through t().
    files: ['app/**/*.tsx', 'src/**/*.tsx'],
    ignores: ['**/*.test.tsx', '**/__tests__/**'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          // Only props that carry text the user reads are checked: label, title,
          // placeholder, accessibilityLabel, confirmLabel... Other props (icon, mode,
          // testID, style values) are never text, so they need no allowlist.
          'jsx-attributes': {
            include: [
              '\\w*([lL]abel|[tT]itle|[pP]laceholder|[hH]int|[dD]escription|[cC]aption|[bB]ody|[mM]essage|[tT]ext|[hH]eading)',
            ],
          },
          // Calls inside JSX whose string arguments are keys, not text.
          callees: {
            exclude: [
              't',
              'tAtlas',
              'tc',
              'tg',
              'tn',
              'tp',
              'setPicking',
              'setPreference',
              'router\\.(push|replace|navigate)',
              'tabIcon',
              'setFilter',
              'fieldError',
              'textField',
              'suggestable',
            ],
          },
          'object-properties': {
            exclude: ['[A-Z_-]+', 'pathname', 'kind', 'keyboardType', 'value'],
          },
        },
      ],
    },
  },
]);
