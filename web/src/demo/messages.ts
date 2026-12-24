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
