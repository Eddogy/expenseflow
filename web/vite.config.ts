import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The version in the footer comes from package.json.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // So that iOS 15 works too (the default target of Vite is Safari 16).
  build: {
    target: ['es2020', 'safari15'],
    rolldownOptions: {
      output: {
        // Libraries change rarely, so they are in their own file: after an update of the site the browser takes them from its cache.
        codeSplitting: { groups: [{ name: 'libraries', test: /node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack|i18next|react-i18next|react-hook-form|openapi-fetch)[\\/]/ }] },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Requests are passed on to the API server: for the browser it is the same address, so CORS is not needed and the cookie works.
  server: {
    proxy: {
      // The development certificate is signed by the computer itself.
      '/api': { target: 'https://localhost:7080', secure: false },
      '/openapi': { target: 'https://localhost:7080', secure: false },
      '/swagger': { target: 'https://localhost:7080', secure: false },
      '/scalar': { target: 'https://localhost:7080', secure: false },
    },
  },
  // The default environment is node; component tests ask for @vitest-environment jsdom themselves.
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
