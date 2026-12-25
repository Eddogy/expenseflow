import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'

// The version in the footer comes from package.json.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// The browser tests that run at the same time have their own API
const api = { target: process.env.API_URL ?? 'https://localhost:7080', secure: false } // the development certificate is signed by the computer itself

// Where the demonstration lives. A picture in the preview of a link needs a full address.
const demoAddress = process.env.DEMO_URL ?? 'https://eddogy.github.io/expenseflow/'
const preview = {
  'og:type': 'website',
  'og:url': demoAddress,
  'og:title': 'ExpenseFlow: receipt in your phone, money in your pocket',
  'og:description': 'Expenses of a small company, from the photo of a receipt to the payment. Try it in the browser as an employee, a manager or an accountant.',
  'og:image': `${demoAddress}share.jpg`,
  'og:image:width': '1200',
  'og:image:height': '630',
}

// The demonstration without a server (src/demo) is a set of plain files, so what nginx says in headers is said by the page itself.
const demoPage: Plugin = {
  name: 'demo-page',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'",
      },
    },
    // What LinkedIn, Messenger and others show when somebody sends the link
    ...Object.entries(preview).map(([property, content]) => ({ tag: 'meta', injectTo: 'head' as const, attrs: { property, content } })),
    { tag: 'meta', injectTo: 'head', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
  ],
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? (process.env.DEMO_BASE ?? '/expenseflow/') : '/',
  plugins: [react(), mode === 'demo' && demoPage],
  cacheDir: process.env.VITE_CACHE ?? 'node_modules/.vite', // two servers at once must not write the same cache
  // So that iOS 15 works too (the default target of Vite is Safari 16).
  build: {
    target: ['es2020', 'safari15'],
    // The styles need their own list: "es2020" means browsers without :is(), and what the build writes instead of it changes which rule wins.
    cssTarget: ['chrome100', 'edge100', 'firefox100', 'safari15'],
    outDir: mode === 'demo' ? 'dist-demo' : 'dist',
    rolldownOptions: {
      input: { index: 'index.html', ...(mode === 'demo' && { 'service-worker': 'src/demo/workers/service-worker.ts', phone: 'phone.html', 'phone-bank': 'phone-bank.html' }) },
      output: {
        // A service worker needs an address that never changes
        entryFileNames: ({ name }) => (name === 'service-worker' ? '[name].js' : 'assets/[name]-[hash].js'),
        // Libraries change rarely, so they are in their own file: after an update of the site the browser takes them from its cache.
        codeSplitting: { groups: [{ name: 'libraries', test: /node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack|i18next|react-i18next|react-hook-form|openapi-fetch)[\\/]/ }] },
      },
    },
  },
  worker: { format: 'es' },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Requests are passed on to the API server: for the browser it is the same address, so CORS is not needed and the cookie works.
  server: {
    proxy: {
      '/api': api,
      '/openapi': api,
      '/scalar': api,
    },
  },
  // The default environment is node; component tests ask for @vitest-environment jsdom themselves.
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
}))
