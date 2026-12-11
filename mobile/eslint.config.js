// ESLint: Expo rekomenduojamos taisyklės.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Sugeneruotų failų netikriname.
    ignores: ['dist/*', '.expo/*', 'expo-env.d.ts', 'src/api/schema.d.ts'],
  },
]);
