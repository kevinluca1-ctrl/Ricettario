// Until 1.0.1 the import knew "farina di mandorle" as almonds with the note "farina": one word of
// the name had been taken for a description. The recipe still holds both words, so the right food
// can be found from what is saved. Only the link changes, never what is written.
import { and, eq, isNotNull } from 'drizzle-orm';

import { foodNamed, indexIngredients } from '@/features/import/mapDraft';

import { rebuildAllRecipeFacts } from '../repositories/derived';
import { listIngredients } from '../repositories/ingredients';
import { recipeIngredients, recipes } from '../schema/tables';
import type { AppDb } from '../types';

/** The ways the two halves of a name stand together: "sour cream", "latte di cocco". */
const JOINED: readonly ((name: string, note: string) => string)[] = [
  (name, note) => `${note} ${name}`,
  (name, note) => `${name} ${note}`,
  (name, note) => `${note} di ${name}`,
  (name, note) => `${name} di ${note}`,
  (name, note) => `${note} d'${name}`,
  (name, note) => `${name} d'${note}`,
];

export function relinkFoods(db: AppDb): void {
  const lines = db
    .select({
      id: recipeIngredients.id,
      food: recipeIngredients.ingredientId,
      name: recipeIngredients.rawText,
      note: recipeIngredients.preparation,
      language: recipes.languageOriginal,
    })
    .from(recipeIngredients)
    .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
    .where(and(isNotNull(recipeIngredients.ingredientId), isNotNull(recipeIngredients.preparation)))
    .all();
  if (lines.length === 0) return;

  const index = indexIngredients(listIngredients(db).filter((food) => food.isSeeded));
  let changed = false;
  for (const { id, food, name, note, language } of lines) {
    const parts = [note ?? '', ...(note ?? '').split(',')].map((part) => part.trim());
    const meant = parts
      .filter((part) => part !== '')
      .flatMap((part) => JOINED.map((join) => foodNamed(index, join(name, part), language ?? '')))
      .find((found) => found !== null);
    if (!meant || meant === food) continue;
    db.update(recipeIngredients)
      .set({ ingredientId: meant })
      .where(eq(recipeIngredients.id, id))
      .run();
    changed = true;
  }
  if (changed) rebuildAllRecipeFacts(db);
}
