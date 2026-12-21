// From a scanned code to a draft the user confirms: what we already know about the code, else
// what the product database says, plus a careful guess at which food in the library it is.
// The guess is a suggestion; the user's choice is remembered for next time.
import { findBarcodeProduct, rememberBarcodeProduct } from '@/db/repositories/barcodes';
import { foodResolver } from '@/db/repositories/spellings';
import type { AppDb } from '@/db/types';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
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
 * The library food a product most likely is: from its name, else from its categories, the most
 * specific one (last in Open Food Facts) first.
 */
export function guessProductFood(
  resolve: FoodResolver,
  draft: Pick<ProductDraft, 'name' | 'categories'>,
): string | null {
  const texts = [draft.name, ...[...draft.categories].reverse().map((c) => c.replace(/-/g, ' '))];
  for (const text of texts) {
    const id = resolve(text);
    if (id) return id;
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
      ingredientId: guessProductFood(foodResolver(db), product),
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
