// What the product database says about a barcode, turned into a draft the user confirms.
// Source: Open Food Facts (open data, ODbL). Only the barcode is sent, nothing else.
import { z } from 'zod';

import type { Language } from '@/i18n/languages';

import { REGION_COUNTRIES, type LookupRegion } from './regions';

export const OFF_ORIGIN = 'https://world.openfoodfacts.org';

const FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'product_name_en',
  'product_name_it',
  'generic_name',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'categories_tags',
  'image_front_small_url',
].join(',');

/** The lookup URL. `cc` and `lc` ask the database for names as sold in the user's region. */
export function productUrl(code: string, region: LookupRegion, language: Language): string {
  const country = REGION_COUNTRIES[region][0] ?? 'de';
  return `${OFF_ORIGIN}/api/v2/product/${code}.json?fields=${FIELDS}&cc=${country}&lc=${language}`;
}

const text = z.string().nullish();

const productSchema = z.object({
  status: z.number(),
  product: z
    .object({
      product_name: text,
      product_name_de: text,
      product_name_en: text,
      product_name_it: text,
      generic_name: text,
      brands: text,
      quantity: text,
      product_quantity: z.union([z.string(), z.number()]).nullish(),
      product_quantity_unit: text,
      categories_tags: z.array(z.string()).nullish(),
      image_front_small_url: text,
    })
    .partial()
    .nullish(),
});

export type ProductDraft = {
  name: string;
  brand: string | null;
  /** Pack content as g, kg, ml, l or pieces; null when the database has none. */
  quantity: number | null;
  unit: string | null;
  categories: string[];
  imageUrl: string | null;
};

const clean = (value: string | null | undefined): string | null => {
  const trimmed = value?.replace(/\s+/g, ' ').trim();
  return trimmed ? trimmed : null;
};

/** Content of a pack in g or ml at most 1000, else kg or l. */
function tidy(amount: number, base: 'g' | 'ml'): { quantity: number; unit: string } {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  if (amount >= 1000 && base === 'g') return { quantity: round(amount / 1000), unit: 'kg' };
  if (amount >= 1000 && base === 'ml') return { quantity: round(amount / 1000), unit: 'l' };
  return { quantity: round(amount), unit: base };
}

const UNIT_FACTORS: Record<string, { base: 'g' | 'ml' | 'pc'; factor: number }> = {
  g: { base: 'g', factor: 1 },
  gr: { base: 'g', factor: 1 },
  gramm: { base: 'g', factor: 1 },
  kg: { base: 'g', factor: 1000 },
  mg: { base: 'g', factor: 0.001 },
  ml: { base: 'ml', factor: 1 },
  cl: { base: 'ml', factor: 10 },
  dl: { base: 'ml', factor: 100 },
  l: { base: 'ml', factor: 1000 },
  lt: { base: 'ml', factor: 1000 },
  liter: { base: 'ml', factor: 1000 },
  litre: { base: 'ml', factor: 1000 },
  litri: { base: 'ml', factor: 1000 },
  oz: { base: 'g', factor: 28.3495 },
  lb: { base: 'g', factor: 453.592 },
  fl: { base: 'ml', factor: 29.5735 },
  pc: { base: 'pc', factor: 1 },
  pcs: { base: 'pc', factor: 1 },
  stk: { base: 'pc', factor: 1 },
  stück: { base: 'pc', factor: 1 },
  pz: { base: 'pc', factor: 1 },
  pezzi: { base: 'pc', factor: 1 },
};

/**
 * "500 g", "1,5 l", "6 x 125 g", "250ml", "12 Stück" into one amount.
 * A multipack is multiplied out; null when nothing usable is written.
 */
export function parsePackText(textValue: string | null | undefined): {
  quantity: number;
  unit: string;
} | null {
  const raw = clean(textValue)?.toLowerCase().replace(',', '.');
  if (!raw) return null;
  const multi = /(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*([a-zäöüß]+)/.exec(raw);
  const single = /(\d+(?:\.\d+)?)\s*([a-zäöüß]+)/.exec(raw);
  const count = multi ? Number(multi[1]) : 1;
  const amount = multi ? Number(multi[2]) : single ? Number(single[1]) : NaN;
  const unitWord = multi ? multi[3] : single?.[2];
  if (!Number.isFinite(amount) || amount <= 0 || !unitWord) return null;
  const unit = UNIT_FACTORS[unitWord];
  if (!unit) return null;
  const total = count * amount * unit.factor;
  if (unit.base === 'pc') return { quantity: total, unit: 'pc' };
  return tidy(total, unit.base);
}

/** Reads the database answer. Null when the barcode is unknown or has no name at all. */
export function parseProduct(json: unknown, language: Language): ProductDraft | null {
  const parsed = productSchema.safeParse(json);
  if (!parsed.success || parsed.data.status !== 1 || !parsed.data.product) return null;
  const p = parsed.data.product;
  const byLanguage = { de: p.product_name_de, en: p.product_name_en, it: p.product_name_it }[
    language
  ];
  const name =
    clean(byLanguage) ??
    clean(p.product_name) ??
    clean(p.product_name_en) ??
    clean(p.product_name_de) ??
    clean(p.product_name_it) ??
    clean(p.generic_name);
  if (!name) return null;

  let pack = parsePackText(p.quantity);
  if (!pack && p.product_quantity !== undefined && p.product_quantity !== null) {
    const amount = Number(p.product_quantity);
    const unit = (p.product_quantity_unit ?? 'g').toLowerCase();
    const base = unit === 'ml' || unit === 'l' ? 'ml' : 'g';
    if (Number.isFinite(amount) && amount > 0)
      pack = tidy(amount * (unit === 'l' || unit === 'kg' ? 1000 : 1), base);
  }
  return {
    name,
    brand: clean(p.brands?.split(',')[0]),
    quantity: pack?.quantity ?? null,
    unit: pack?.unit ?? null,
    categories: (p.categories_tags ?? []).map((tag) => tag.replace(/^[a-z]{2}:/, '')),
    imageUrl: clean(p.image_front_small_url),
  };
}
