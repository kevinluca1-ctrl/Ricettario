/** @jest-environment node */
import { searchWebPhotos } from '../webPhotosClient';
import { licenseLabel, parseWebPhotos, webPhotoSearchUrl } from '../webPhotos';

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
  it('searches by the title only, free licenses, photographs, no mature content', () => {
    const url = new URL(webPhotoSearchUrl('  Spaghetti   alla Carbonara '));
    expect(url.searchParams.get('q')).toBe('Spaghetti alla Carbonara food');
    expect(url.searchParams.get('license')).toBe('cc0,pdm,by,by-sa');
    expect(url.searchParams.get('mature')).toBe('false');
    expect(url.searchParams.get('category')).toBe('photograph');
    expect(() => webPhotoSearchUrl(' a ')).toThrow();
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

  it('fetches, and fails loudly on an error status', async () => {
    const ok = jest.fn(async () => new Response(JSON.stringify({ results: [good] })));
    expect(await searchWebPhotos('Carbonara', ok as unknown as typeof fetch)).toHaveLength(1);
    const bad = jest.fn(async () => new Response('x', { status: 429 }));
    await expect(searchWebPhotos('Carbonara', bad as unknown as typeof fetch)).rejects.toThrow(
      '429',
    );
  });
});
