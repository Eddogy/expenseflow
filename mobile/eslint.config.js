// ESLint: the rules Expo recommends.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Generated files are not checked.
    ignores: ['dist/*', '.expo/*', 'expo-env.d.ts', 'src/api/schema.d.ts'],
  },
]);
