/** @jest-environment node */
import {
  DOWNLOAD_WIDTH,
  imageInfoUrl,
  isReusableLicense,
  itemImageUrl,
  parseImageInfo,
  parseItemImage,
} from '../commons';
import claims from './fixtures/claims-culurgiones.json';
import culurgione from './fixtures/commons-culurgione.json';
import pavlova from './fixtures/commons-pavlova.json';

// Fixtures are live answers from 2026-12-07.
type Json = Record<string, unknown>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const info = (json: Json) =>
  (json as { query: { pages: { imageinfo: Json[] }[] } }).query.pages[0]!.imageinfo[0] as Json & {
    extmetadata: Record<string, { value: string }>;
  };

describe('commons requests', () => {
  it('sends only the item id or the file name', () => {
    const item = new URL(itemImageUrl('Q3699362'));
    expect(item.searchParams.get('entity')).toBe('Q3699362');
    expect(item.searchParams.get('property')).toBe('P18');
    expect(() => itemImageUrl('Q1|Q2')).toThrow();

    const file = new URL(imageInfoUrl('Pavlova dessert.JPG'));
    expect(file.origin).toBe('https://commons.wikimedia.org');
    expect(file.searchParams.get('titles')).toBe('File:Pavlova dessert.JPG');
    expect(file.searchParams.get('iiurlwidth')).toBe(String(DOWNLOAD_WIDTH));
  });
});

describe('reading commons answers', () => {
  it('reads the image file name of a Wikidata item', () => {
    expect(parseItemImage(claims)).toBe('Culurgione.jpg');
    expect(parseItemImage({ claims: {} })).toBeNull();
    expect(parseItemImage({ error: { code: 'no-such-entity' } })).toBeNull();
  });

  it('prefers a preferred image and skips deprecated ones', () => {
    const claim = (value: string, rank: string) => ({
      rank,
      mainsnak: { datavalue: { value } },
    });
    expect(
      parseItemImage({
        claims: {
          P18: [
            claim('old.jpg', 'deprecated'),
            claim('a.jpg', 'normal'),
            claim('b.jpg', 'preferred'),
          ],
        },
      }),
    ).toBe('b.jpg');
  });

  it('reads a CC BY-SA photo with its credit, HTML removed', () => {
    expect(parseImageInfo(culurgione)).toEqual({
      // The original is smaller than 1600 px, so Commons gives the original.
      downloadUrl: expect.stringContaining(
        'upload.wikimedia.org/wikipedia/commons/0/0d/Culurgione.jpg',
      ),
      width: 800,
      height: 533,
      attribution: {
        source: 'wikimedia',
        license: 'CC BY-SA 2.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
        author: 'andria',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Culurgione.jpg',
      },
    });
  });

  it('reads a public domain photo without a license link', () => {
    const photo = parseImageInfo(pavlova);
    expect(photo?.attribution).toEqual({
      source: 'wikimedia',
      license: 'Public domain',
      licenseUrl: null,
      author: 'Hazel Fowler',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pavlova_dessert.JPG',
    });
    expect(photo?.downloadUrl).toContain('1920px-Pavlova_dessert.JPG');
    expect([photo?.width, photo?.height]).toEqual([1946, 1449]);
  });

  it('does not offer photos with other licenses, restrictions or file types', () => {
    const nonFree = clone(culurgione) as Json;
    info(nonFree).extmetadata.LicenseShortName = { value: 'Fair use' };
    expect(parseImageInfo(nonFree)).toBeNull();

    const restricted = clone(culurgione) as Json;
    info(restricted).extmetadata.Restrictions = { value: 'trademarked' };
    expect(parseImageInfo(restricted)).toBeNull();

    const drawing = clone(culurgione) as Json;
    info(drawing).mime = 'image/svg+xml';
    expect(parseImageInfo(drawing)).toBeNull();

    expect(parseImageInfo({ query: { pages: [{ missing: true }] } })).toBeNull();
  });

  it('knows which licenses allow reuse', () => {
    for (const license of ['CC BY 4.0', 'CC BY-SA 3.0 de', 'CC0', 'CC0 1.0', 'Public domain']) {
      expect(isReusableLicense(license)).toBe(true);
    }
    for (const license of ['CC BY-NC 2.0', 'CC BY-ND 4.0', 'Fair use', 'GFDL', '']) {
      expect(isReusableLicense(license)).toBe(false);
    }
  });
});
