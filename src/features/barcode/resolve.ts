// From a scanned code to a draft the user confirms: what we already know about the code, else
// what the product database says, plus a careful guess at which food in the library it is.
// The guess is a suggestion; the user's choice is remembered for next time.
import { findBarcodeProduct, rememberBarcodeProduct } from '@/db/repositories/barcodes';
import {
  listIngredients,
  normalizeForSearch,
  type IngredientRow,
} from '@/db/repositories/ingredients';
import type { AppDb } from '@/db/types';
import type { Language } from '@/i18n/languages';

import type { Gtin } from './gtin';
import { lookupBarcode, type Fetcher } from './lookup';
import type { ProductDraft } from './product';
import type { LookupRegion } from './regions';

export type ScanDraft = {
  code: string;
  name: string;
  brand: string | null;
  ingredientId: string | null;
  quantity: number | null;
  unit: string | null;
  /** Where the answer came from: this phone, the product database, or nowhere (type it once). */
  source: 'local' | 'database' | 'none';
  /** The lookup could not reach the database. */
  offline: boolean;
};

/**
 * The library food a product most likely is. Conservative: a word of the product name or one
 * of its categories has to equal a name or synonym of the food, so "Spaghetti n.5" finds
 * Spaghetti but a brand name finds nothing.
 */
export function guessIngredient(
  all: readonly IngredientRow[],
  draft: Pick<ProductDraft, 'name' | 'categories'>,
): string | null {
  const index = new Map<string, string>();
  for (const ingredient of all) {
    const names = [
      ...Object.values(ingredient.names),
      ...Object.values(ingredient.synonyms).flatMap((list) => list ?? []),
    ];
    for (const name of names) {
      if (!name) continue;
      const key = normalizeForSearch(name);
      if (!index.has(key)) index.set(key, ingredient.id);
    }
  }
  const words = (text: string) =>
    normalizeForSearch(text)
      .split(/[^\p{L}]+/u)
      .filter((word) => word.length >= 3);
  const whole = normalizeForSearch(draft.name);
  const fromName = index.get(whole);
  if (fromName) return fromName;
  // Most specific category last in Open Food Facts: try those from the end.
  for (const category of [...draft.categories].reverse()) {
    const hit = index.get(normalizeForSearch(category.replace(/-/g, ' ')));
    if (hit) return hit;
  }
  const singular = (word: string) =>
    word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word;
  const lookup = (word: string) => index.get(word) ?? index.get(singular(word));
  for (const category of [...draft.categories].reverse()) {
    const hit = lookup(normalizeForSearch(category.replace(/-/g, ' ')));
    if (hit) return hit;
  }
  const candidates = words(draft.name).sort((a, b) => b.length - a.length);
  for (const word of candidates) {
    const hit = lookup(word);
    if (hit) return hit;
  }
  // German compounds: "Vollmilch" is a milk. The longest food name the word ends with.
  const keys = [...index.keys()]
    .filter((key) => key.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const word of candidates) {
    const key = keys.find((k) => word.length > k.length && word.endsWith(k));
    if (key) return index.get(key) ?? null;
  }
  return null;
}

export async function resolveBarcode(
  db: AppDb,
  gtin: Gtin,
  region: LookupRegion,
  language: Language,
  fetcher?: Fetcher,
): Promise<ScanDraft> {
  const known = findBarcodeProduct(db, gtin.code);
  if (known && (known.source === 'user' || known.ingredientId)) {
    return {
      code: gtin.code,
      name: known.name,
      brand: known.brand,
      ingredientId: known.ingredientId,
      quantity: known.packQuantity,
      unit: known.packUnit,
      source: 'local',
      offline: false,
    };
  }
  const result = await lookupBarcode(gtin.code, region, language, fetcher);
  if (result.status === 'found') {
    const { product } = result;
    return {
      code: gtin.code,
      name: product.name,
      brand: product.brand,
      ingredientId: guessIngredient(listIngredients(db), product),
      quantity: product.quantity,
      unit: product.unit,
      source: 'database',
      offline: false,
    };
  }
  if (known) {
    return {
      code: gtin.code,
      name: known.name,
      brand: known.brand,
      ingredientId: known.ingredientId,
      quantity: known.packQuantity,
      unit: known.packUnit,
      source: 'local',
      offline: result.status === 'offline',
    };
  }
  return {
    code: gtin.code,
    name: '',
    brand: null,
    ingredientId: null,
    quantity: null,
    unit: null,
    source: 'none',
    offline: result.status === 'offline',
  };
}

/** Keeps the confirmed product so the same code is answered at once, offline, next time. */
export function rememberScan(
  db: AppDb,
  draft: Pick<ScanDraft, 'code' | 'name' | 'brand' | 'ingredientId' | 'quantity' | 'unit'>,
): void {
  rememberBarcodeProduct(db, {
    gtin: draft.code,
    name: draft.name,
    brand: draft.brand,
    ingredientId: draft.ingredientId,
    packQuantity: draft.quantity,
    packUnit: draft.unit,
    source: 'user',
  });
}
