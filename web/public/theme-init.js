// theme-init.js – picks the light or dark theme BEFORE the page is painted for the first time.
//
// Why a separate file and not a line in index.html: the strict security policy (CSP) does not allow inline code,
// and this file comes from our own server (script-src 'self'). It runs synchronously (no type="module"),
// so the theme is set before the first frame and a user of the dark theme never sees a white flash.
//
// The rule is the same as in src/lib/theme.ts: the user's own choice first, then the system setting.
(() => {
  try {
    const choice = localStorage.getItem('expenseflow-theme-choice');
    const dark = choice ? choice === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch {
    // Storage is not available (e.g. a private window): the light theme stays, and React applies the right one later.
  }
})();
