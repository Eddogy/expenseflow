import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Poraštėje rodoma versija imama iš package.json.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Kad veiktų ir iOS 15 (Vite numatytasis tikslas – Safari 16).
  build: { target: ['es2020', 'safari15'] },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Užklausos persiunčiamos API serveriui: naršyklei tai tas pats adresas, todėl nereikia CORS ir veikia slapukas.
  server: {
    proxy: {
      // Kūrimo sertifikatas pasirašytas paties kompiuterio.
      '/api': { target: 'https://localhost:7080', secure: false },
      '/openapi': { target: 'https://localhost:7080', secure: false },
      '/swagger': { target: 'https://localhost:7080', secure: false },
      '/scalar': { target: 'https://localhost:7080', secure: false },
    },
  },
  // Numatytoji aplinka node; komponentų testai patys nurodo @vitest-environment jsdom.
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
