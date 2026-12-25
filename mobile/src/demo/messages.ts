// What the app and the page with the server tell each other. The other side is web/src/demo/phone.ts, with the same types.

/** A photo travels as base64: only text can be sent to a page. */
export interface Question {
  id: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  text?: string;
  form?: [name: string, value: string | { name: string; type: string; base64: string }][];
}

export type Answer = { kind: 'answer'; id: number; status: number; headers: Record<string, string> } & ({ text: string } | { base64: string });

/** The server about itself. */
export type News =
  | { kind: 'downloading'; done: number } // from 0 to 1
  | { kind: 'filling' } // the sample data is being created
  | { kind: 'ready'; password: string }
  | { kind: 'failed' };

/** What the page that shows the test bank says (web/src/demo/phoneBank.ts): it is open, or a link or a button was pressed in it. */
export type FromBank = { kind: 'ready' } | { kind: 'go'; url: string; form?: string };
