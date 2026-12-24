import type { Answer, News, PhoneQuestion, Question, ToPhone } from './messages.ts';

// The server for the Android app, when somebody tries the app without a company. The app opens phone.html out of sight, so the
// same C# server that answers the website of the demonstration works inside the phone, and no computer has to be left on for it.
// The app asks by calling window.ask, and the answers go back to it as messages.

declare global {
  interface Window {
    ask: (question: PhoneQuestion) => Promise<void>;
    /** Put here by the app. */
    ReactNativeWebView?: { postMessage: (text: string) => void };
  }
}

const tell = (message: ToPhone) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));

const server = new Worker(new URL('./workers/server.ts', import.meta.url), { type: 'module', name: 'phone' });
server.onmessage = (message: MessageEvent<News>) => tell(message.data);
server.onerror = (event) => tell({ kind: 'failed', reason: event.message });

window.ask = async ({ id, method, url, headers, text, form }) => {
  // The browser itself turns a form with a photo into bytes and writes the header that belongs to them
  const request = new Request(url, { method, headers, body: form === undefined ? text : formOf(form) });
  const question: Question = { method, url, headers: Object.fromEntries(request.headers), body: await request.arrayBuffer() };
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }: MessageEvent<Answer>) => tell({ kind: 'answer', id, status: data.status, headers: data.headers, ...contentOf(data) });
  server.postMessage(question, [port2, question.body]);
};

function formOf(fields: NonNullable<PhoneQuestion['form']>): FormData {
  const form = new FormData();
  for (const [name, value] of fields) {
    if (typeof value === 'string') form.append(name, value);
    else form.append(name, new Blob([Uint8Array.from(atob(value.base64), (char) => char.charCodeAt(0))], { type: value.type }), value.name);
  }
  return form;
}

/** Only text can be sent to the app, so pictures travel as base64. */
function contentOf({ headers, body }: Answer): { text: string } | { base64: string } {
  const type = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
  if (body.length === 0 || /json|text/.test(type)) return { text: new TextDecoder().decode(body) };
  let binary = '';
  for (let at = 0; at < body.length; at += 0x8000) binary += String.fromCharCode(...body.subarray(at, at + 0x8000)); // all at once is too much for one call
  return { base64: btoa(binary) };
}
