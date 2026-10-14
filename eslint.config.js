// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    rules: {
      // Forms are filled once from server data inside an effect (onboarding, send quote, request).
      // That is intentional; keep the rule visible as a warning instead of an error.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
