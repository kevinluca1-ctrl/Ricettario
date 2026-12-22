// A ZIP file written and read one entry at a time, so an archive with hundreds of photos never has
// to fit into memory. Text is packed, everything else is stored: a JPEG does not get any smaller.
// Plain ZIP without the 64 bit extension: up to 4 GB and 65,535 files.
import pako from 'pako';

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END_LENGTH = 22;
/** The end record may be followed by a comment of up to 64 KB. */
const LONGEST_END = END_LENGTH + 0xffff;
const UTF8_NAMES = 0x0800;
const STORED = 0;
const PACKED = 8;
const MOST_BYTES = 0xffffffff;
const MOST_ENTRIES = 0xffff;

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

let table: Uint32Array | null = null;

function crcTable(): Uint32Array {
  if (table) return table;
  table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

export function crc32(bytes: Uint8Array): number {
  const lookup = crcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = (lookup[(crc ^ (bytes[i] as number)) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipInput =
  | { name: string; text: string }
  /** Read when its turn comes, and forgotten once it is written. */
  | { name: string; read: () => Promise<Uint8Array> | Uint8Array };

type Written = { name: Uint8Array; method: number; crc: number; packed: number; size: number };

/** The part a local and a central header have in common. */
function putCommon(view: DataView, at: number, entry: Written, date: Date): void {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day =
    (Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  view.setUint16(at, 20, true);
  view.setUint16(at + 2, UTF8_NAMES, true);
  view.setUint16(at + 4, entry.method, true);
  view.setUint16(at + 6, time, true);
  view.setUint16(at + 8, day, true);
  view.setUint32(at + 10, entry.crc, true);
  view.setUint32(at + 14, entry.packed, true);
  view.setUint32(at + 18, entry.size, true);
  view.setUint16(at + 22, entry.name.length, true);
}

/** Writes the entries in order and returns the length of the file. */
export async function writeZip(
  write: (bytes: Uint8Array) => Promise<void> | void,
  inputs: readonly ZipInput[],
  options: { date?: Date; onEntry?: (done: number) => void } = {},
): Promise<number> {
  if (inputs.length > MOST_ENTRIES) throw new ZipError('Too many files');
  const { date = new Date(), onEntry } = options;
  const directory: Uint8Array[] = [];
  let at = 0;
  const put = async (bytes: Uint8Array) => {
    if (at + bytes.length > MOST_BYTES) throw new ZipError('Too large');
    await write(bytes);
    at += bytes.length;
  };
  for (const [index, input] of inputs.entries()) {
    const name = new TextEncoder().encode(input.name);
    const plain = 'text' in input ? new TextEncoder().encode(input.text) : await input.read();
    const body = 'text' in input ? pako.deflateRaw(plain) : plain;
    const entry: Written = {
      name,
      method: 'text' in input ? PACKED : STORED,
      crc: crc32(plain),
      packed: body.length,
      size: plain.length,
    };
    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, LOCAL, true);
    putCommon(localView, 4, entry, date);
    local.set(name, 30);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, CENTRAL, true);
    centralView.setUint16(4, 20, true);
    putCommon(centralView, 6, entry, date);
    centralView.setUint32(42, at, true);
    central.set(name, 46);
    directory.push(central);

    await put(local);
    await put(body);
    onEntry?.(index + 1);
  }
  const start = at;
  for (const central of directory) await put(central);
  const end = new Uint8Array(END_LENGTH);
  const view = new DataView(end.buffer);
  view.setUint32(0, END, true);
  view.setUint16(8, directory.length, true);
  view.setUint16(10, directory.length, true);
  view.setUint32(12, at - start, true);
  view.setUint32(16, start, true);
  await put(end);
  return at;
}

/** Where a ZIP is read from: a file, or bytes in memory. */
export type ZipSource = {
  size: number;
  read: (at: number, length: number) => Promise<Uint8Array> | Uint8Array;
};

export const bytesSource = (bytes: Uint8Array): ZipSource => ({
  size: bytes.length,
  read: (at, length) => bytes.slice(at, at + length),
});

export type ZipEntry = { name: string; size: number; read: () => Promise<Uint8Array> };

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

async function exactly(source: ZipSource, at: number, length: number): Promise<Uint8Array> {
  if (at < 0 || at + length > source.size) throw new ZipError('Points outside the file');
  const bytes = length === 0 ? new Uint8Array() : await source.read(at, length);
  if (bytes.length !== length) throw new ZipError('The file ends too early');
  return bytes;
}

type Found = { method: number; crc: number; packed: number; size: number; at: number };

async function readEntry(source: ZipSource, found: Found): Promise<Uint8Array> {
  const view = viewOf(await exactly(source, found.at, 30));
  if (view.getUint32(0, true) !== LOCAL) throw new ZipError('Entry not found');
  const start = found.at + 30 + view.getUint16(26, true) + view.getUint16(28, true);
  const body = await exactly(source, start, found.packed);
  if (found.method === STORED) {
    if (body.length !== found.size) throw new ZipError('Wrong length');
    return body;
  }
  if (found.method !== PACKED) throw new ZipError(`Unknown packing ${found.method}`);
  let plain: Uint8Array | undefined;
  try {
    plain = pako.inflateRaw(body);
  } catch {
    // pako throws plain strings.
  }
  // Only what was packed is checked in full. A stored photo with one wrong byte is still a photo.
  if (plain?.length !== found.size || crc32(plain) !== found.crc) {
    throw new ZipError('Damaged entry');
  }
  return plain;
}

/** The files of a ZIP by name, folders left out. Their contents are read on demand. */
export async function readZip(source: ZipSource): Promise<Map<string, ZipEntry>> {
  const tailLength = Math.min(source.size, LONGEST_END);
  const tail = viewOf(await exactly(source, source.size - tailLength, tailLength));
  let end = tailLength - END_LENGTH;
  while (end >= 0 && tail.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new ZipError('Not a ZIP file');
  const count = tail.getUint16(end + 10, true);
  const length = tail.getUint32(end + 12, true);
  const directory = await exactly(source, tail.getUint32(end + 16, true), length);
  const view = viewOf(directory);
  const entries = new Map<string, ZipEntry>();
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > length || view.getUint32(at, true) !== CENTRAL) {
      throw new ZipError('Damaged directory');
    }
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(directory.slice(at + 46, at + 46 + nameLength));
    const found: Found = {
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      at: view.getUint32(at + 42, true),
    };
    if (!name.endsWith('/')) {
      entries.set(name, { name, size: found.size, read: () => readEntry(source, found) });
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}
