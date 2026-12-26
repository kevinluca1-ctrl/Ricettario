// A large archive with everything in it, for load tests. The same numbers give the same archive.
import { addToShopping, addInventoryItem } from '../repositories/pantry';
import { addRecipePhotos } from '../repositories/photos';
import { listStores, recordPrice } from '../repositories/prices';
import { createRecipe } from '../repositories/recipes';
import { saveTranslation } from '../repositories/translations';
import { createVariant } from '../repositories/variants';
import { INGREDIENT_SEED } from '../seed/ingredients';
import type { AppDb } from '../types';

const FIRST = [
  'Pasta',
  'Zuppa di',
  'Omas',
  'Geschmorte',
  'Roasted',
  'Quick',
  'Torta di',
  'Salat mit',
];
const LAST = [
  'alla contadina',
  'mit Kräutern',
  'della nonna',
  'for Sunday',
  'aus dem Ofen',
  'al forno',
];
const CUISINES = ['cuisine.italian', 'cuisine.german', 'cuisine.french', 'cuisine.indian'];
const COURSES = ['course.first_course', 'course.main_course', 'course.dessert', 'course.side_dish'];
const PLACES = ['it.sardegna.gallura', 'it.sardegna.barbagia', 'it'];
const LONG =
  'Stir slowly until the sauce coats the spoon, taste it, and wait for the smell of toasted flour. ';

export type BigArchive = { recipes: number; stock: number; shopping: number; prices: number };

/** Every 10th recipe gets a variant, every 5th a translation and a photo. Returns the ids. */
export function fillBigArchive(db: AppDb, size: BigArchive): string[] {
  const food = (n: number) => INGREDIENT_SEED[n % INGREDIENT_SEED.length]!;
  const ids: string[] = [];
  for (let r = 0; r < size.recipes; r += 1) {
    const main = food(r * 7).names;
    const title = `${FIRST[r % FIRST.length]} ${r % 3 ? main.de : main.it} ${LAST[(r * 5) % LAST.length]} ${r}`;
    const id = createRecipe(
      db,
      {
        title,
        description: r % 4 ? null : LONG.repeat(3),
        cuisine: CUISINES[r % CUISINES.length],
        course: COURSES[r % COURSES.length],
        tags: ['tag.under_30_min', 'tag.traditional'].slice(r % 2),
        prepMin: 5 + (r % 40),
        cookMin: 10 + (r % 90),
        servingsBase: 2 + (r % 5),
        spiceLevel: r % 6 ? null : (((r % 5) + 1) as 1 | 2 | 3 | 4 | 5),
        ingredients: Array.from({ length: 8 + (r % 10) }, (_, i) => {
          const one = food(r * 7 + i * 13);
          return { rawText: one.names.en, ingredientId: one.id, quantity: 50 + i * 25, unit: 'g' };
        }),
        steps: Array.from({ length: 3 + (r % 6) }, (_, i) => ({
          text: `${i + 1}: ${LONG.repeat(1 + (i % 3))}`,
          durationSec: i % 2 ? 600 : null,
        })),
        origins: [{ placeId: PLACES[r % PLACES.length]! }],
      },
      { languageOriginal: 'en', now: () => 1_700_000_000_000 + r * 60_000 },
    );
    ids.push(id);
    if (r % 5 === 0) {
      saveTranslation(db, id, 'de', { texts: { [title]: `Übersetzt ${r}` }, fromAi: true });
      addRecipePhotos(db, id, [{ path: `photos/big${r}.jpg`, width: 1600, height: 1200 }]);
    }
    if (r % 10 === 0)
      createVariant(db, id, {
        title: `${title} (mild)`,
        variantType: 'personal',
        variantSummary: null,
      });
  }
  const shops = listStores(db);
  for (let i = 0; i < size.stock; i += 1) {
    addInventoryItem(db, {
      ingredientId: food(i).id,
      name: `${food(i).names.de} ${i}`,
      quantity: i % 9 ? 100 + i : null,
      unit: 'g',
      location: (['pantry', 'fridge', 'freezer'] as const)[i % 3],
      expiresOn: i % 4 ? null : `2027-0${1 + (i % 9)}-15`,
    });
  }
  addToShopping(
    db,
    Array.from({ length: size.shopping }, (_, i) => ({
      ingredientId: null,
      name: `Item ${i}`,
      quantity: 1 + (i % 5),
      unit: 'pc',
    })),
  );
  for (let i = 0; i < size.prices; i += 1) {
    recordPrice(db, {
      ingredientId: food(i % 200).id,
      name: food(i % 200).names.de,
      storeId: shops[i % Math.max(1, shops.length)]?.id ?? null,
      priceCents: 99 + (i % 400),
      packQuantity: 500,
      packUnit: 'g',
    });
  }
  return ids;
}
