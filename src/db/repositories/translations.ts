// Recipes in other languages, stored beside the original and never instead of it (ADR-0016).
import { and, asc, eq } from 'drizzle-orm';

import type { Language } from '@/i18n/languages';
import { tidyText } from '@/lib/tidyText';

import { recipes, recipeTranslations } from '../schema/tables';
import type { AppDb } from '../types';

export type TranslationRow = typeof recipeTranslations.$inferSelect;

export function listTranslations(db: AppDb, recipeId: string): TranslationRow[] {
  return db
    .select()
    .from(recipeTranslations)
    .where(eq(recipeTranslations.recipeId, recipeId))
    .orderBy(asc(recipeTranslations.language))
    .all();
}

/** Saves the translation of a recipe into one language, replacing an earlier one. */
export function saveTranslation(
  db: AppDb,
  recipeId: string,
  language: Language,
  input: { texts: Record<string, string>; fromAi: boolean },
  now = Date.now(),
): void {
  const recipe = db
    .select({ title: recipes.title })
    .from(recipes)
    .where(eq(recipes.id, recipeId))
    .get();
  if (!recipe) throw new Error(`Recipe not found: ${recipeId}`);
  const texts = Object.fromEntries(
    Object.entries(input.texts)
      .map(([source, text]) => [source, text.trim()] as const)
      .filter(([, text]) => text !== ''),
  );
  const row = { title: texts[recipe.title] ?? null, texts, fromAi: input.fromAi, updatedAt: now };
  db.insert(recipeTranslations)
    .values({ recipeId, language, ...row })
    .onConflictDoUpdate({
      target: [recipeTranslations.recipeId, recipeTranslations.language],
      set: row,
    })
    .run();
}

export function deleteTranslation(db: AppDb, recipeId: string, language: Language): void {
  db.delete(recipeTranslations)
    .where(
      and(eq(recipeTranslations.recipeId, recipeId), eq(recipeTranslations.language, language)),
    )
    .run();
}

/** Corrects the language a recipe is written in. */
export function setOriginalLanguage(db: AppDb, recipeId: string, language: Language): void {
  db.update(recipes).set({ languageOriginal: language }).where(eq(recipes.id, recipeId)).run();
}

/** After an edit the list title follows the new original title; the texts stay as they are. */
export function refreshTranslatedTitles(db: AppDb, recipeId: string, title: string): void {
  for (const row of listTranslations(db, recipeId)) {
    const next = row.texts[tidyText(title)] ?? null;
    if (next === row.title) continue;
    db.update(recipeTranslations)
      .set({ title: next })
      .where(
        and(
          eq(recipeTranslations.recipeId, recipeId),
          eq(recipeTranslations.language, row.language),
        ),
      )
      .run();
  }
}

/** A variant starts with the texts of its parent, so their translations still hold. */
export function copyTranslations(
  db: AppDb,
  fromId: string,
  to: { id: string; title: string },
): void {
  for (const row of listTranslations(db, fromId)) {
    db.insert(recipeTranslations)
      .values({ ...row, recipeId: to.id, title: row.texts[tidyText(to.title)] ?? null })
      .run();
  }
}
