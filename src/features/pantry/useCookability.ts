import { useMemo } from 'react';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  allRecipeNeedLines,
  ingredientFacts,
  listInventory,
  toStockItem,
} from '@/db/repositories/pantry';

import { cookability, type Cookability } from './stock';

/** How much of every recipe is at home. */
export function useCookability(): ReadonlyMap<string, Cookability> {
  const db = useDb();
  const needsByRecipe = useDbQuery(allRecipeNeedLines);
  const stockRows = useDbQuery(listInventory);
  return useMemo(() => {
    const stock = stockRows.map(toStockItem);
    const facts = ingredientFacts(db);
    const map = new Map<string, Cookability>();
    for (const [id, lines] of needsByRecipe) {
      map.set(
        id,
        cookability(lines, stock, (key) => facts.get(key) ?? {}),
      );
    }
    return map;
  }, [db, needsByRecipe, stockRows]);
}
