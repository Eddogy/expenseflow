// What the three parts of the demonstration tell each other:
//   service worker  → page    "somebody asks /api/…"
//   page            → server  the same question (the server is .NET in a thread of its own)
//   server          → service worker, straight through the port that came with the question

export interface Question {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: ArrayBuffer;
}

export interface Answer {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array<ArrayBuffer>;
}

/** The server about itself. */
export type News =
  | { kind: 'downloading'; done: number } // from 0 to 1
  | { kind: 'filling' } // the sample data is being created
  | { kind: 'ready'; password: string; today: string }
  | { kind: 'failed'; reason: string };

/** What the Android app asks when it has no server of its own (phone.ts). A photo travels as base64. */
export interface PhoneQuestion {
  id: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  text?: string;
  form?: [name: string, value: string | { name: string; type: string; base64: string }][];
}

/** What the app hears back. The same is written in mobile/src/demo/messages.ts. */
export type ToPhone = News | ({ kind: 'answer'; id: number; status: number; headers: Record<string, string> } & ({ text: string } | { base64: string }));

/** The page that shows the test bank in the app (phoneBank.ts): it is open, or a link or a button was pressed in it. */
export type FromBank = { kind: 'ready' } | { kind: 'go'; url: string; form?: string };
