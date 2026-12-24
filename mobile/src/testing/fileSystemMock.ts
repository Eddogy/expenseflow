// The files of the phone in memory, only as much of expo-file-system as the app uses.
const files = new Map<string, string>();

const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');

class File {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = join(parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  textSync() {
    const text = files.get(this.uri);
    if (text === undefined) throw new Error(`No such file: ${this.uri}`);
    return text;
  }
  writeSync(text: string) {
    files.set(this.uri, text);
  }
  async write(data: ArrayBuffer) {
    files.set(this.uri, new TextDecoder().decode(data));
  }
  copySync(to: File) {
    files.set(to.uri, this.textSync());
  }
  delete() {
    files.delete(this.uri);
  }
}

class Directory {
  uri: string;
  constructor(...parts: unknown[]) {
    this.uri = join(parts);
  }
  get exists() {
    return [...files.keys()].some((name) => name.startsWith(`${this.uri}/`));
  }
  create() {
    // Folders exist as soon as they have a file
  }
  delete() {
    for (const name of [...files.keys()]) if (name.startsWith(`${this.uri}/`)) files.delete(name);
  }
}

export const fileSystemMock = { File, Directory, Paths: { document: { uri: 'document' }, cache: { uri: 'cache' } } };
export const phoneFiles = files;
