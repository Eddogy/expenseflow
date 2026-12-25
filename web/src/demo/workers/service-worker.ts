import type { Answer, Question } from '../messages.ts';

// Stands between the website and the network. Requests to /api and to the bank go to the server that runs inside the page,
// so the website itself works exactly as it does with a real server: pictures, links and downloads included.

declare const self: ServiceWorkerGlobalScope;

const folder = new URL(self.registration.scope).pathname; // "/expenseflow/"

const isApi = (path: string) => path.startsWith('api/');
const isBankPage = (path: string) => path.startsWith('bank/') && !path.includes('.'); // its pictures and styles are ordinary files
const isFile = (path: string) => /\.[a-z0-9]+$/i.test(path); // the film, a picture: they are opened as they are

const pathOf = (address: string) => new URL(address).pathname.slice(folder.length);

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('message', (event) => event.waitUntil(self.clients.claim())); // a page that was opened past us asks for us

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (origin !== self.location.origin || !pathname.startsWith(folder)) return;

  const path = pathOf(event.request.url);
  if (isApi(path) || isBankPage(path)) event.respondWith(ask(event));
  // The bank sends the person back: the page notices it and closes the frame, so there is nothing to show in it
  else if (event.request.destination === 'iframe') event.respondWith(new Response('', { headers: { 'Content-Type': 'text/html' } }));
  // Any address of the website is the same file, the rest is done by the router
  else if (event.request.mode === 'navigate' && !isFile(path)) event.respondWith(fetch(`${folder}index.html`, { cache: 'no-cache' })); // asks whether there is a newer one
});

/** The page with the server: the one that asks or, for a receipt in a new tab and for the frame of the bank, the last one used. */
async function pageWithServer(askedBy: string): Promise<Client | undefined> {
  const pages = (await self.clients.matchAll({ type: 'window' })).filter((page) => !isApi(pathOf(page.url)) && !isBankPage(pathOf(page.url)));
  return pages.find((page) => page.id === askedBy) ?? pages.find((page) => page.frameType !== 'nested') ?? pages[0];
}

async function ask(event: FetchEvent): Promise<Response> {
  const { request } = event;
  const page = await pageWithServer(event.clientId);
  if (page === undefined) return Response.redirect(folder); // the page was closed: begin from the start

  const question: Question = { method: request.method, url: request.url, headers: Object.fromEntries(request.headers), body: await request.arrayBuffer() };
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise<Answer>((resolve) => {
    port1.onmessage = (message: MessageEvent<Answer>) => resolve(message.data);
  });
  page.postMessage(question, [port2, question.body]);

  const { status, headers, body } = await answer;
  return new Response(body.length > 0 ? body : null, { status, headers });
}
