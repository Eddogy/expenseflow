import { lazy } from 'react';

// The demonstration without a server: the real server (src/ExpenseFlow.Demo) runs inside the visitor's browser.
// The rest of the website knows only this file. In the ordinary build everything here is null and none of it is packed.
const isDemo = import.meta.env.MODE === 'demo';

/** Starts the server; the page can be shown when it is done. */
export const startDemo = isDemo
  ? () => Promise.all([import('./server.ts'), import('../styles/demo.css')]).then(([{ start }]) => start())
  : null;

/** The strip above the program: who the visitor is, and what can be tried. */
export const DemoBar = isDemo ? lazy(() => import('./DemoBar.tsx')) : null;

/** Instead of the sign-in form. */
export const ChoosePerson = isDemo ? lazy(() => import('./ChoosePerson.tsx')) : null;

/** Receipts for those who have none at hand. */
export const SampleReceipts = isDemo ? lazy(() => import('./SampleReceipts.tsx')) : null;
