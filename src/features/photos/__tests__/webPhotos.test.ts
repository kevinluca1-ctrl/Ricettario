/** @jest-environment node */
import { createTestDb } from '@/db/testing/testDb';

import { savedWebPhotos, saveWebPhotos, searchWebPhotos } from '../webPhotosClient';
import {
  licenseLabel,
  mergeWebPhotos,
  parseWebPhotos,
  webPhotoQueries,
  webPhotoSearchUrl,
} from '../webPhotos';

const good = {
  id: 'a1',
  url: 'https://example.org/full.jpg',
  thumbnail: 'https://example.org/thumb.jpg',
  creator: 'Anna',
  license: 'by-sa',
  license_version: '4.0',
  license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  foreign_landing_url: 'https://example.org/photo/a1',
};

describe('browse web photos', () => {
  it('searches by words only, free licenses, no mature content, photographs on request', () => {
    const url = new URL(webPhotoSearchUrl('  Spaghetti   alla Carbonara food '));
    expect(url.searchParams.get('q')).toBe('Spaghetti alla Carbonara food');
    expect(url.searchParams.get('license')).toBe('cc0,pdm,by,by-sa');
    expect(url.searchParams.get('mature')).toBe('false');
    expect(url.searchParams.get('category')).toBe('photograph');
    expect(
      new URL(webPhotoSearchUrl('Carbonara', { category: false })).searchParams.has('category'),
    ).toBe(false);
    expect(Number(url.searchParams.get('page_size'))).toBeGreaterThanOrEqual(20);
    expect(() => webPhotoSearchUrl(' a ')).toThrow();
  });

  it('turns an odd title into several searches (found on the phone: too few photos)', () => {
    const queries = webPhotoQueries('Braised Pork Belly (Hong Shao Rou/红烧肉) (optimized)');
    expect(queries.map((query) => query.q)).toEqual([
      'Braised Pork Belly food',
      'Braised Pork Belly',
      'Hong Shao Rou food',
      'Pork Belly food',
    ]);
    expect(queries[0]?.category).toBe(true);
    expect(webPhotoQueries('Spaghetti "carbonara"').map((query) => query.q)).toEqual([
      'Spaghetti carbonara food',
      'Spaghetti carbonara',
    ]);
    expect(webPhotoQueries('红烧肉')).toEqual([]);
    expect(webPhotoQueries('Lasagne bolognese (variant)')[0]?.q).toBe('Lasagne bolognese food');
  });

  it('merges lists with the best first and no photo twice', () => {
    const photo = (id: string, url = `https://example.org/${id}.jpg`) => ({
      id,
      thumbUrl: url,
      downloadUrl: url,
      attribution: {} as never,
    });
    const merged = mergeWebPhotos([
      [photo('a'), photo('b')],
      [photo('b'), photo('c'), photo('d', 'https://example.org/a.jpg')],
    ]);
    expect(merged.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('turns results into photos with their credit', () => {
    expect(parseWebPhotos({ results: [good] })).toEqual([
      {
        id: 'a1',
        thumbUrl: 'https://example.org/thumb.jpg',
        downloadUrl: 'https://example.org/full.jpg',
        attribution: {
          source: 'import',
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
          author: 'Anna',
          sourceUrl: 'https://example.org/photo/a1',
        },
      },
    ]);
  });

  it('drops insecure links, licenses that do not allow reuse and broken rows', () => {
    const results = [
      { ...good, id: 'b', url: 'http://example.org/x.jpg' },
      { ...good, id: 'c', license: 'by-nc' },
      { id: 'd' },
      { ...good, id: 'e', thumbnail: null, license: 'cc0', license_version: '1.0' },
    ];
    const photos = parseWebPhotos({ results });
    expect(photos.map((p) => p.id)).toEqual(['e']);
    expect(photos[0]?.thumbUrl).toBe(good.url);
    expect(photos[0]?.attribution.license).toBe('CC0 1.0');
    expect(parseWebPhotos('nope')).toEqual([]);
  });

  it('labels licenses', () => {
    expect(licenseLabel('pdm')).toBe('Public domain');
    expect(licenseLabel('by', '2.0')).toBe('CC BY 2.0');
  });

  /** A Commons search answer as served on 2026-12-22, shortened. */
  const page = (index: number, name: string, license = 'CC BY-SA 4.0') => ({
    title: `File:${name}.jpg`,
    index,
    imageinfo: [
      {
        width: 4000,
        height: 3000,
        mime: 'image/jpeg',
        url: `https://upload.wikimedia.org/wikipedia/commons/0/0d/${name}.jpg`,
        thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/${name}.jpg/330px-${name}.jpg`,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:${name}.jpg`,
        extmetadata: {
          LicenseShortName: { value: license },
          Artist: { value: '<a href="//x">Anna</a>' },
        },
      },
    ],
  });
  const pages = (count: number, name = 'Dish') => ({
    query: { pages: Array.from({ length: count }, (_, i) => page(i + 1, `${name}${i}`)) },
  });
  const busy = { error: { code: 'cirrussearch-too-busy-error', info: 'Search is too busy' } };
  const json = (body: unknown) => new Response(JSON.stringify(body));
  const isCommons = (url: string) => new URL(url).host === 'commons.wikimedia.org';
  /** Answers per service, in order; the last one repeats. Records the addresses asked. */
  function service(commons: (() => Response)[], openverse: (() => Response)[]) {
    const asked: string[] = [];
    let c = 0;
    let o = 0;
    const fetcher = (async (url: string) => {
      asked.push(url);
      const next = isCommons(url)
        ? commons[Math.min(c++, commons.length - 1)]
        : openverse[Math.min(o++, openverse.length - 1)];
      return next!();
    }) as unknown as typeof fetch;
    return { fetcher, asked, commons: () => c, openverse: () => o };
  }
  const throttled = () => new Response('{"detail":"Request was throttled."}', { status: 429 });
  const wait = async () => undefined;

  it('still finds photos when Openverse allows no more searches today (found on the phone)', async () => {
    const net = service([() => json(pages(3))], [throttled]);
    const photos = await searchWebPhotos('Culurgiones', net.fetcher, { wait });
    expect(photos).toHaveLength(3);
    expect(photos[0]).toEqual({
      id: 'commons:Dish0.jpg',
      thumbUrl: expect.stringContaining('/330px-'),
      downloadUrl: expect.stringContaining('/1920px-'),
      attribution: {
        source: 'wikimedia',
        license: 'CC BY-SA 4.0',
        licenseUrl: null,
        author: 'Anna',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Dish0.jpg',
      },
    });
  });

  it('asks Openverse not at all when Commons has enough, else only once', async () => {
    const plenty = service([() => json(pages(20))], [() => json({ results: [good] })]);
    await searchWebPhotos('Pork Belly (Hong Shao Rou)', plenty.fetcher, { wait });
    expect(plenty.commons()).toBe(1);
    expect(plenty.openverse()).toBe(0);

    const few = service([() => json(pages(1))], [() => json({ results: [good] })]);
    const photos = await searchWebPhotos('Pork Belly (Hong Shao Rou)', few.fetcher, { wait });
    expect(few.openverse()).toBe(1);
    expect(photos.map((photo) => photo.id)).toEqual(['commons:Dish0.jpg', 'a1']);
  });

  it('lists files by name when the Commons search is busy, which it says with status 200', async () => {
    const net = service([() => json(busy), () => json(pages(20))], [throttled]);
    expect(await searchWebPhotos('Carbonara', net.fetcher, { wait })).toHaveLength(20);
    expect(net.commons()).toBe(2);
    expect(new URL(net.asked[1]!).searchParams.get('gaiprefix')).toBe('Carbonara');
  });

  it('takes a busy Commons for a failure, never for "nothing found"', async () => {
    const down = service([() => json(busy)], [throttled]);
    await expect(searchWebPhotos('Carbonara', down.fetcher, { wait })).rejects.toThrow();
    expect(down.commons()).toBe(3);

    const noName = service([() => json(busy), () => json({}), () => json(busy)], [throttled]);
    await expect(searchWebPhotos('Carbonara', noName.fetcher, { wait })).rejects.toThrow();

    const backup = service([() => json(busy)], [() => json({ results: [good] })]);
    expect(await searchWebPhotos('Carbonara', backup.fetcher, { wait })).toHaveLength(1);
  });

  it('says nothing was found when Commons answered without photos', async () => {
    const net = service([() => json({ batchcomplete: true })], [throttled]);
    expect(await searchWebPhotos('Xyzzy', net.fetcher, { wait })).toEqual([]);
  });

  it('keeps a full result per title, but not a short one found while a service was busy', async () => {
    const db = await createTestDb();
    const photos = parseWebPhotos({
      results: Array.from({ length: 12 }, (_, i) => ({ ...good, id: `a${i}` })),
    });
    expect(savedWebPhotos(db, 'Carbonara')).toBeNull();
    saveWebPhotos(db, 'Carbonara', photos.slice(0, 2));
    expect(savedWebPhotos(db, 'Carbonara')).toBeNull();
    saveWebPhotos(db, 'Carbonara', photos);
    expect(savedWebPhotos(db, ' carbonara ')).toEqual(photos);
    expect(savedWebPhotos(db, 'Lasagne')).toBeNull();
  });
});
