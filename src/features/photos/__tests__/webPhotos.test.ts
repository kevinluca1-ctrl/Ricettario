/** @jest-environment node */
import { searchWebPhotos } from '../webPhotosClient';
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

  it('runs every search and merges the answers', async () => {
    const other = { ...good, id: 'a2', url: 'https://example.org/other.jpg' };
    const seen: string[] = [];
    const fetcher = jest.fn(async (url: string) => {
      seen.push(new URL(url).searchParams.get('q') ?? '');
      return new Response(JSON.stringify({ results: seen.length === 1 ? [good] : [good, other] }));
    });
    const photos = await searchWebPhotos(
      'Pork Belly (Hong Shao Rou)',
      fetcher as unknown as typeof fetch,
    );
    expect(photos.map((photo) => photo.id)).toEqual(['a1', 'a2']);
    expect(seen.length).toBeGreaterThanOrEqual(3);
  });

  it('keeps going when one search fails, and fails loudly only when all do', async () => {
    let n = 0;
    const half = jest.fn(async () =>
      ++n === 1
        ? new Response('x', { status: 429 })
        : new Response(JSON.stringify({ results: [good] })),
    );
    expect(await searchWebPhotos('Carbonara', half as unknown as typeof fetch)).toHaveLength(1);
    const bad = jest.fn(async () => new Response('x', { status: 429 }));
    await expect(searchWebPhotos('Carbonara', bad as unknown as typeof fetch)).rejects.toThrow(
      '429',
    );
  });
});
