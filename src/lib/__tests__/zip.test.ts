/** @jest-environment node */
import JSZip from 'jszip';

import { bytesSource, crc32, readZip, writeZip, ZipError, type ZipInput } from '../zip';

const text = (value: string) => new TextEncoder().encode(value);

async function zipOf(inputs: ZipInput[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const length = await writeZip((bytes) => void parts.push(bytes), inputs);
  const zip = Buffer.concat(parts);
  expect(zip.length).toBe(length);
  return new Uint8Array(zip);
}

const photo = Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256);

it('knows the checksum everybody uses', () => {
  expect(crc32(text('123456789'))).toBe(0xcbf43926);
});

it('writes a file other programs open', async () => {
  const zip = await JSZip.loadAsync(
    await zipOf([
      { name: 'data.json', text: 'Käse 日本 👩‍🍳 '.repeat(500) },
      { name: 'images/ä.jpg', read: () => photo },
      { name: 'empty', text: '' },
    ]),
    { checkCRC32: true },
  );
  expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['data.json', 'images/ä.jpg']));
  expect(await zip.file('data.json')!.async('string')).toBe('Käse 日本 👩‍🍳 '.repeat(500));
  expect(await zip.file('images/ä.jpg')!.async('uint8array')).toEqual(photo);
  expect(await zip.file('empty')!.async('string')).toBe('');
});

it.each(['STORE', 'DEFLATE'] as const)(
  'reads what other programs wrote (%s)',
  async (compression) => {
    const zip = new JSZip();
    zip.folder('images');
    zip.file('data.json', 'Käse '.repeat(900));
    zip.file('images/a.jpg', photo, { compression });
    const bytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      comment: 'made elsewhere',
      // Lengths then stand behind the contents, as archivers that write in one go do it.
      streamFiles: compression === 'DEFLATE',
    });
    const files = await readZip(bytesSource(bytes));
    expect([...files.keys()].sort()).toEqual(['data.json', 'images/a.jpg']);
    expect(await files.get('images/a.jpg')!.read()).toEqual(photo);
    expect(new TextDecoder().decode(await files.get('data.json')!.read())).toBe(
      'Käse '.repeat(900),
    );
  },
);

it('holds one file at a time while writing and reads only what is asked for', async () => {
  let open = 0;
  const inputs = Array.from({ length: 50 }, (_, i) => ({
    name: `${i}.jpg`,
    read: async () => {
      open += 1;
      return photo;
    },
  }));
  let seen = 0;
  const parts: Uint8Array[] = [];
  await writeZip(
    async (bytes) => {
      parts.push(bytes);
      // Nothing is read ahead of what is being written.
      expect(open - seen).toBeLessThanOrEqual(1);
    },
    inputs,
    { onEntry: (done) => (seen = done) },
  );
  const zip = new Uint8Array(Buffer.concat(parts));
  let read = 0;
  const files = await readZip({
    size: zip.length,
    read: (at, length) => {
      read += length;
      return zip.slice(at, at + length);
    },
  });
  read = 0;
  await files.get('7.jpg')!.read();
  expect(read).toBe(30 + photo.length);
});

it('says so when it is no ZIP, was cut off or has a damaged text', async () => {
  const zip = await zipOf([{ name: 'data.json', text: 'abc'.repeat(3000) }]);
  await expect(readZip(bytesSource(new Uint8Array()))).rejects.toBeInstanceOf(ZipError);
  await expect(readZip(bytesSource(text('not a zip at all, only words')))).rejects.toBeInstanceOf(
    ZipError,
  );
  await expect(readZip(bytesSource(zip.slice(0, -5)))).rejects.toBeInstanceOf(ZipError);
  const damaged = zip.slice();
  damaged[45] = damaged[45]! ^ 0xff;
  const files = await readZip(bytesSource(damaged));
  await expect(files.get('data.json')!.read()).rejects.toBeInstanceOf(ZipError);
});
