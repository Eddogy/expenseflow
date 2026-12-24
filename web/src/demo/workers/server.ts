import type { Answer, News, Question } from '../messages.ts';

// The server: .NET, started by the browser in a thread of its own, so that the page never freezes.
// The C# side is src/ExpenseFlow.Demo.

declare const self: DedicatedWorkerGlobalScope;

interface Bridge {
  StartAsync(website: string, isPhone: boolean): Promise<string>;
  AnswerAsync(method: string, url: string, headers: string, body: Uint8Array, answer: object): Promise<void>;
}

interface DotnetBuilder {
  withConfig(config: object): DotnetBuilder;
  withResourceLoader(load: (type: string, name: string, address: string) => Promise<Response> | null): DotnetBuilder;
  create(): Promise<{
    getAssemblyExports(name: string): Promise<{ ExpenseFlow: { Demo: { Browser: { Bridge: Bridge } } } }>;
    getConfig(): { mainAssemblyName: string };
  }>;
}

const website = `${self.location.origin}${import.meta.env.BASE_URL}`;
const tell = (news: News) => self.postMessage(news);

let asked = 0;
let arrived = 0;

/** One of the two hundred files of the server. The hosting packs them on the way, so about 12 MB travel instead of 40. */
async function fetchFile(address: string): Promise<Response> {
  asked++;
  const file = await fetch(address);
  tell({ kind: 'downloading', done: ++arrived / asked });
  return file;
}

async function start(): Promise<Bridge> {
  const { dotnet } = (await import(/* @vite-ignore */ `${website}_framework/dotnet.js`)) as { dotnet: DotnetBuilder };
  const runtime = await dotnet
    .withConfig({ loadAllSatelliteResources: true }) // both languages, not only the one of the browser
    .withResourceLoader((_type, _name, address) => (address.endsWith('.js') ? null : fetchFile(address))) // it imports the scripts itself
    .create();
  tell({ kind: 'filling' });
  const { Bridge: bridge } = (await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName)).ExpenseFlow.Demo.Browser;
  const { password, today } = JSON.parse(await bridge.StartAsync(website, self.name === 'phone')) as { password: string; today: string };
  tell({ kind: 'ready', password, today });
  return bridge;
}

const started = start();
started.catch((error: unknown) => tell({ kind: 'failed', reason: String(error) }));

// Not self.onmessage: where it is set, .NET takes this thread for one of its own helpers and waits forever
self.addEventListener('message', async (message: MessageEvent<Question>) => {
  const { method, url, headers, body } = message.data;
  const port = message.ports[0];
  const answer: Partial<{ status: number; headers: string; body: Uint8Array<ArrayBuffer> }> = {};
  try {
    const bridge = await started; // questions asked too early simply wait
    await bridge.AnswerAsync(method, url, JSON.stringify(headers), new Uint8Array(body), answer);
  } catch {
    answer.status = 500;
  }
  const { status = 500, body: content = new Uint8Array() } = answer;
  const reply: Answer = { status, headers: JSON.parse(answer.headers ?? '{}') as Record<string, string>, body: content };
  port?.postMessage(reply, [content.buffer]);
});
