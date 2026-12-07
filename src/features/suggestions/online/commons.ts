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
const imageInfoSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        imageinfo: z
          .array(
            z.object({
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
            }),
          )
          .optional(),
      }),
    ),
  }),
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

/**
 * The photo and its credit, or null when it may not be offered: unknown or
 * non-reusable license, extra restrictions (e.g. trademark or personality rights),
 * or not a JPEG, PNG or WebP.
 */
export function parseImageInfo(json: unknown): CommonsPhoto | null {
  const result = imageInfoSchema.safeParse(json);
  if (!result.success) return null;
  const info = result.data.query.pages[0]?.imageinfo?.[0];
  if (!info || !MIMES.includes(info.mime)) return null;
  const meta = info.extmetadata;
  const license = text(meta.LicenseShortName);
  if (!license || !isReusableLicense(license)) return null;
  if (text(meta.Restrictions)) return null;
  return {
    // Commons may serve the original or a standard size instead of the asked width,
    // so only the shape is taken from here; the saved copy is measured after download.
    downloadUrl: info.thumburl ?? info.url,
    width: info.width,
    height: info.height,
    attribution: {
      source: 'wikimedia',
      license,
      licenseUrl: text(meta.LicenseUrl),
      author: text(meta.Artist),
      sourceUrl: info.descriptionurl,
    },
  };
}
