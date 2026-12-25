// Up to version 3.2.0 the service worker answered every address with the website, the film too, and it is still in the browser of
// everybody who has been here. For them this page opens at the address of a file: we fetch the new one and ask for the file again.

const ASKED = 'demo-file-asked';

/** True – the page is being loaded again. Only once for an address, because the file may really not exist. */
export async function reopenFile(): Promise<boolean> {
  const { pathname } = window.location;
  if (!/\.[a-z0-9]+$/i.test(pathname)) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration === undefined || sessionStorage.getItem(ASKED) === pathname) return false;
    sessionStorage.setItem(ASKED, pathname);
    await registration.update();
    await settled(registration.installing ?? registration.waiting);
  } catch {
    return false; // a private window
  }
  window.location.reload();
  return true;
}

/** Waits until a new service worker has taken over; nothing to wait for if there is none. */
const settled = (worker: ServiceWorker | null) =>
  new Promise<void>((resolve) => {
    const check = () => (worker === null || worker.state === 'activated' || worker.state === 'redundant') && resolve();
    worker?.addEventListener('statechange', check);
    check();
  });
