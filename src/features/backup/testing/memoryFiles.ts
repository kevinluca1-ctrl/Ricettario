// The phone's files and the cloud's documents in memory, for tests of backup and restore. Behaves like
// expo-file-system on Android: a document of another app cannot be read and written at once, and
// a write that does not truncate keeps the end of a longer older file.
type Part = string | { uri: string };

const join = (parts: Part[]) =>
  parts.map((part) => (typeof part === 'string' ? part : part.uri).replace(/\/+$/, '')).join('/');

export function memoryFiles() {
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>();
  /** What the storage does wrong. `opened` counts files opened for writing, by uri. */
  const state = {
    refuses: false,
    loses: false,
    noCopy: false,
    largestWrite: 0,
    opened: new Map<string, number>(),
    picked: null as string | null,
  };
  const isDocument = (uri: string) => uri.startsWith('content://');

  class File {
    uri: string;
    constructor(...parts: Part[]) {
      this.uri = join(parts);
    }
    static pickFileAsync = async () =>
      state.picked
        ? { canceled: false, result: new File(state.picked) }
        : { canceled: true, result: null };
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.length ?? 0;
    }
    private content(): Uint8Array {
      const bytes = files.get(this.uri);
      if (!bytes) throw new Error(`No file ${this.uri}`);
      return bytes;
    }
    async bytes() {
      return this.content();
    }
    create() {
      if (this.exists) throw new Error('exists');
      files.set(this.uri, new Uint8Array());
    }
    delete() {
      this.content();
      files.delete(this.uri);
    }
    async write(bytes: Uint8Array) {
      files.set(this.uri, bytes);
    }
    async copy(to: File) {
      if (state.noCopy) throw new Error('This provider cannot copy');
      if (to.exists) throw new Error('exists');
      files.set(to.uri, this.content().slice());
    }
    open(mode: 'r' | 'wt') {
      const { uri } = this;
      if (mode === 'wt') {
        if (isDocument(uri) && state.refuses) throw new Error('no permission');
        if (!isDocument(uri)) this.content();
        state.opened.set(uri, (state.opened.get(uri) ?? 0) + 1);
        if (!(isDocument(uri) && state.loses)) files.set(uri, new Uint8Array());
      } else if (isDocument(uri)) throw new Error('Read a copy: a cloud may not allow jumping');
      let at = 0;
      return {
        set offset(value: number) {
          at = value;
        },
        readBytes: async (length: number) => {
          const part = files.get(uri)!.slice(at, at + length);
          at += part.length;
          return part;
        },
        writeBytes: async (bytes: Uint8Array) => {
          state.largestWrite = Math.max(state.largestWrite, bytes.length);
          if (isDocument(uri) && state.loses) return;
          const old = files.get(uri)!;
          const next = new Uint8Array(old.length + bytes.length);
          next.set(old);
          next.set(bytes, old.length);
          files.set(uri, next);
        },
        close: () => undefined,
      };
    }
  }

  class Directory {
    uri: string;
    constructor(...parts: Part[]) {
      this.uri = join(parts);
    }
    get exists() {
      return folders.has(this.uri);
    }
    create() {
      folders.add(this.uri);
    }
    delete() {
      folders.delete(this.uri);
      for (const uri of [...files.keys()]) if (uri.startsWith(`${this.uri}/`)) files.delete(uri);
    }
  }

  return {
    files,
    state,
    module: {
      File,
      Directory,
      FileMode: { ReadOnly: 'r', Truncate: 'wt' },
      Paths: { document: 'file:///doc', cache: 'file:///cache' },
    },
  };
}

export type MemoryFiles = ReturnType<typeof memoryFiles>;
