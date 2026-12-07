import { asc, desc, isNull } from 'drizzle-orm';

import type { HabitRow } from '@/features/suggestions/archiveHabits';

import { dishes, recipes } from '../schema/tables';
import type { AppDb } from '../types';

export type DishRow = typeof dishes.$inferSelect;

/** The whole dish dictionary (a few hundred rows), for matching while typing a title. */
export function listDishes(db: AppDb): DishRow[] {
  return db.select().from(dishes).orderBy(asc(dishes.id)).all();
}

/** What a title suggestion can take over from one of the user's own recipes. */
export type ArchiveDish = {
  id: string;
  title: string;
  dishLocalName: string | null;
  cuisine: string | null;
  course: string | null;
  difficulty: DishRow['difficulty'];
  prepMin: number | null;
  cookMin: number | null;
  /** Wikidata item, when the recipe was picked from Wikidata. */
  wikidataId: string | null;
};

/** Own recipes that are not variants: their titles are the user's own spellings (F58). */
export function listArchiveDishes(db: AppDb): ArchiveDish[] {
  return db
    .select({
      id: recipes.id,
      title: recipes.title,
      dishLocalName: recipes.dishLocalName,
      cuisine: recipes.cuisine,
      course: recipes.course,
      difficulty: recipes.difficulty,
      prepMin: recipes.prepMin,
      cookMin: recipes.cookMin,
      wikidataId: recipes.wikidataId,
    })
    .from(recipes)
    .where(isNull(recipes.parentRecipeId))
    .orderBy(asc(recipes.title))
    .all();
}

/** Cuisine, course, tags and servings of own recipes (not variants), newest first (F58). */
export function listHabitRows(db: AppDb): HabitRow[] {
  return db
    .select({
      cuisine: recipes.cuisine,
      course: recipes.course,
      tags: recipes.tags,
      servings: recipes.servingsBase,
    })
    .from(recipes)
    .where(isNull(recipes.parentRecipeId))
    .orderBy(desc(recipes.updatedAt))
    .all();
}
