import { afterEach } from 'vitest';
import '../i18n/index.ts'; // the app loads the texts at start-up, so tests need them too

// Settings shared by component tests. Function tests run in the "node" environment (no document) and need nothing from here.
if (typeof document !== 'undefined') {
  // jsdom cannot scroll (scrollIntoView is not implemented), and forms call scrollToFirstError after an error, so it is stubbed
  Element.prototype.scrollIntoView = () => {};

  // After each test the drawn component is removed, so that the next test starts with a clean screen
  // (usually the library does it, but only with global test variables, which are not switched on here)
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => cleanup());
}
