import type { FromBank } from './messages.ts';

// An empty page for the test bank in the Android app. The bank works inside the phone (phone.ts), so its pages have no address
// on the internet: the app brings them here to be shown, and hears what was pressed.

declare global {
  interface Window {
    show: (html: string, address: string) => void;
  }
}

const tell = (message: FromBank) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
let shown = ''; // the address of the page that is shown now

window.show = (html, address) => {
  shown = address;
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.documentElement.lang = page.documentElement.lang;
  document.head.replaceChildren(...page.head.children);
  document.body.replaceChildren(...page.body.childNodes);
  window.scrollTo(0, 0);
};

// Addresses in the page are written for the bank, not for this empty page
const full = (address: string | null | undefined) => new URL(address ?? '', shown).href;

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new URLSearchParams();
  new FormData(event.target as HTMLFormElement).forEach((value, name) => typeof value === 'string' && fields.append(name, value));
  tell({ kind: 'go', url: full(event.submitter?.getAttribute('formaction')), form: fields.toString() });
});

document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest('a');
  if (!link) return;
  event.preventDefault();
  tell({ kind: 'go', url: full(link.getAttribute('href')) });
});

tell({ kind: 'ready' });
