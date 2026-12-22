// Cover photo suggestions from Wikimedia Commons (docs/PLAN.md 6.10, level 4;
// docs/SOURCES.md section 4). Pure: builds the requests and reads the answers. Only
// the Wikidata item id and the file name are sent.
import { z } from 'zod';

import type { PhotoAttribution } from '@/db/repositories/photos';
import { plainText } from '@/features/photos/credit';

const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
/** Long edge of the downloaded copy; the app stores photos at most this size anyway. */
export const DOWNLOAD_WIDTH = 1600;

const ITEM_ID = /^Q\d+$/;
const MIMES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Licenses that allow reuse with credit: public domain, CC0, CC BY and CC BY-SA
 * (any version and port). Anything else, e.g. "fair use" or a custom text, is not offered.
 */
const REUSABLE_LICENSE =
  /^(public domain|pd(-[\w.-]+)?|cc0( 1\.0)?|cc by(-sa)? \d(\.\d)?( [a-z-]+)?)$/i;

export function isReusableLicense(license: string): boolean {
  return REUSABLE_LICENSE.test(license.trim());
}

/** The main image of a Wikidata item (property P18). */
export function itemImageUrl(itemId: string): string {
  if (!ITEM_ID.test(itemId)) throw new Error(`Not a Wikidata item: ${itemId}`);
  const params = new URLSearchParams({
    action: 'wbgetclaims',
    entity: itemId,
    property: 'P18',
    format: 'json',
    origin: '*',
  });
  return `${WIKIDATA_API}?${params.toString()}`;
}

const claimsSchema = z.object({
  claims: z.object({
    P18: z
      .array(
        z.object({
          rank: z.string().optional(),
          mainsnak: z.object({ datavalue: z.object({ value: z.string() }).optional() }),
        }),
      )
      .optional(),
  }),
});

/** File name of the item's image, preferring a "preferred" one; null when it has none. */
export function parseItemImage(json: unknown): string | null {
  const result = claimsSchema.safeParse(json);
  if (!result.success) return null;
  const claims = (result.data.claims.P18 ?? []).filter(
    (claim) => claim.rank !== 'deprecated' && claim.mainsnak.datavalue,
  );
  const best = claims.find((claim) => claim.rank === 'preferred') ?? claims[0];
  return best?.mainsnak.datavalue?.value ?? null;
}

export function imageInfoUrl(fileName: string): string {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'imageinfo',
    titles: `File:${fileName}`,
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(DOWNLOAD_WIDTH),
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|AttributionRequired|Restrictions',
    format: 'json',
    formatversion: '2',
    origin: '*',
  });
  return `${COMMONS_API}?${params.toString()}`;
}

const metaValue = z.object({ value: z.union([z.string(), z.number(), z.boolean()]) }).optional();
const fileSchema = z.object({
  url: z.string().url(),
  thumburl: z.string().url().optional(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mime: z.string(),
  descriptionurl: z.string().url(),
  extmetadata: z
    .object({
      LicenseShortName: metaValue,
      LicenseUrl: metaValue,
      Artist: metaValue,
      Restrictions: metaValue,
    })
    .partial(),
});
const imageInfoSchema = z.object({
  query: z.object({ pages: z.array(z.object({ imageinfo: z.array(fileSchema).optional() })) }),
});

export type CommonsPhoto = {
  /** Copy to download, about DOWNLOAD_WIDTH wide (or the original when smaller). */
  downloadUrl: string;
  /** Size of the original: gives the shape for the preview. */
  width: number;
  height: number;
  attribution: PhotoAttribution;
};

const text = (value: { value: string | number | boolean } | undefined): string | null =>
  value === undefined ? null : plainText(String(value.value));

/** The credit of a file, or null when it may not be offered (see `parseImageInfo`). */
function reusableCredit(info: z.infer<typeof fileSchema>): PhotoAttribution | null {
  if (!MIMES.includes(info.mime)) return null;
  const meta = info.extmetadata;
  const license = text(meta.LicenseShortName);
  if (!license || !isReusableLicense(license)) return null;
  if (text(meta.Restrictions)) return null;
  return {
    source: 'wikimedia',
    license,
    licenseUrl: text(meta.LicenseUrl),
    author: text(meta.Artist),
    sourceUrl: info.descriptionurl,
  };
}

/**
 * The photo and its credit, or null when it may not be offered: unknown or
 * non-reusable license, extra restrictions (e.g. trademark or personality rights),
 * or not a JPEG, PNG or WebP.
 */
export function parseImageInfo(json: unknown): CommonsPhoto | null {
  const result = imageInfoSchema.safeParse(json);
  if (!result.success) return null;
  const info = result.data.query.pages[0]?.imageinfo?.[0];
  const attribution = info ? reusableCredit(info) : null;
  if (!info || !attribution) return null;
  return {
    // Commons may serve the original or a standard size instead of the asked width,
    // so only the shape is taken from here; the saved copy is measured after download.
    downloadUrl: info.thumburl ?? info.url,
    width: info.width,
    height: info.height,
    attribution,
  };
}

/** Widths Wikimedia keeps ready: the preview, and the copy to download. */
const PREVIEW_WIDTH = 330;
const COPY_WIDTH = 1920;

const FILE_PARAMS = {
  action: 'query',
  prop: 'imageinfo',
  iiprop: 'url|size|mime|extmetadata',
  iiurlwidth: String(PREVIEW_WIDTH),
  iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|AttributionRequired|Restrictions',
  format: 'json',
  formatversion: '2',
  origin: '*',
};

/** Photos whose name or description has all the words, best first. */
export function commonsSearchUrl(query: string, limit: number): string {
  // A leading "-" would exclude the word.
  const words = query.split(/\s+/).map((word) => word.replace(/^-+/, ''));
  const params = new URLSearchParams({
    ...FILE_PARAMS,
    generator: 'search',
    gsrsearch: `${words.filter(Boolean).join(' ')} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: String(limit),
  });
  return `${COMMONS_API}?${params.toString()}`;
}

/**
 * Photos whose file name starts with this text. Finds less than the search, but does not use
 * the search engine, so it still answers while that one is "too busy".
 */
export function commonsByNameUrl(name: string, limit: number): string {
  const params = new URLSearchParams({
    ...FILE_PARAMS,
    generator: 'allimages',
    gaiprefix: name.trim(),
    gailimit: String(limit),
  });
  return `${COMMONS_API}?${params.toString()}`;
}

const searchSchema = z.object({
  // Commons says "too busy" with status 200 and this field.
  error: z.undefined().optional(),
  query: z.object({ pages: z.array(z.unknown()) }).optional(),
});
const foundSchema = z.object({
  title: z.string(),
  /** Rank in a search; a list by name has none. */
  index: z.number().default(0),
  imageinfo: z.array(fileSchema).min(1),
});

export type FoundCommonsPhoto = {
  fileName: string;
  thumbUrl: string;
  downloadUrl: string;
  attribution: PhotoAttribution;
};

/** The reusable photos of a search or list, best first; null when the answer is not a result. */
export function parseCommonsSearch(json: unknown): FoundCommonsPhoto[] | null {
  const answer = searchSchema.safeParse(json);
  if (!answer.success) return null;
  return (answer.data.query?.pages ?? [])
    .flatMap((raw) => {
      const page = foundSchema.safeParse(raw);
      return page.success ? [page.data] : [];
    })
    .sort((a, b) => a.index - b.index)
    .flatMap((page) => {
      const info = page.imageinfo[0];
      const attribution = info ? reusableCredit(info) : null;
      if (!info || !attribution) return [];
      const thumbUrl = info.thumburl ?? info.url;
      return [
        {
          fileName: page.title.replace(/^File:/, ''),
          thumbUrl,
          downloadUrl:
            info.width > COPY_WIDTH && thumbUrl.includes(`/${PREVIEW_WIDTH}px-`)
              ? thumbUrl.replace(`/${PREVIEW_WIDTH}px-`, `/${COPY_WIDTH}px-`)
              : info.url,
          attribution,
        },
      ];
    });
}
