// Unfinished work (docs/adr/0037): written while the user types, gone once it is saved or thrown
// away. The payload is text for the database; features/drafts knows what is in it.
import { desc, eq, inArray } from 'drizzle-orm';

import {
  ingredients,
  photos,
  places,
  recipeDrafts,
  recipes,
  themes,
  trashItems,
} from '../schema/tables';
import type { DraftKind } from '../schema/types';
import type { AppDb } from '../types';
import { trashPhotoUris } from './trash';

export type DraftRow = typeof recipeDrafts.$inferSelect;

export type DraftToKeep = {
  id: string;
  kind: DraftKind;
  recipeId: string | null;
  title: string;
  payload: string;
};

/** Writes the draft, new or again. Its recipe may have been deleted meanwhile: then not. */
export function keepDraft(db: AppDb, draft: DraftToKeep, now: number = Date.now()): void {
  const { id, kind, recipeId, title, payload } = draft;
  if (recipeId !== null) {
    const recipe = db.select({ id: recipes.id }).from(recipes).where(eq(recipes.id, recipeId));
    if (!recipe.get()) return;
  }
  db.insert(recipeDrafts)
    .values({ id, kind, recipeId, title, payload, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: recipeDrafts.id, set: { title, payload, updatedAt: now } })
    .run();
}

export function getDraft(db: AppDb, id: string): DraftRow | null {
  return db.select().from(recipeDrafts).where(eq(recipeDrafts.id, id)).get() ?? null;
}

const LISTED = {
  id: recipeDrafts.id,
  kind: recipeDrafts.kind,
  recipeId: recipeDrafts.recipeId,
  title: recipeDrafts.title,
  updatedAt: recipeDrafts.updatedAt,
};
export type DraftListItem = Pick<DraftRow, keyof typeof LISTED>;

/** Without the payloads, the newest first. */
export function listDrafts(db: AppDb): DraftListItem[] {
  return db.select(LISTED).from(recipeDrafts).orderBy(desc(recipeDrafts.updatedAt)).all();
}

export function listDraftsOf(db: AppDb, recipeId: string): DraftListItem[] {
  return db
    .select(LISTED)
    .from(recipeDrafts)
    .where(eq(recipeDrafts.recipeId, recipeId))
    .orderBy(desc(recipeDrafts.updatedAt))
    .all();
}

export function removeDraft(db: AppDb, id: string): void {
  db.delete(recipeDrafts).where(eq(recipeDrafts.id, id)).run();
}

/** What a recipe points at in other tables. */
type Named = {
  ingredients: readonly ({ kind: 'group' } | { kind: 'ingredient'; ingredientId: string | null })[];
  origins: readonly { placeId: string }[];
  themeIds: readonly string[];
};

/**
 * The values without what is no longer there: an own ingredient, theme or place may be deleted
 * while a draft names it, and the recipe could then not be saved.
 */
export function withoutGone<T extends Partial<Named>>(db: AppDb, values: T): T {
  const { ingredients: rows, origins, themeIds } = values;
  const known = (table: typeof ingredients | typeof places | typeof themes, ids: string[]) =>
    new Set(
      ids.length === 0
        ? []
        : db
            .select({ id: table.id })
            .from(table)
            .where(inArray(table.id, ids))
            .all()
            .map((row) => row.id),
    );
  const foods = known(
    ingredients,
    (rows ?? []).flatMap((row) =>
      row.kind === 'ingredient' && row.ingredientId ? [row.ingredientId] : [],
    ),
  );
  const where = known(
    places,
    (origins ?? []).map((origin) => origin.placeId),
  );
  const about = known(themes, [...(themeIds ?? [])]);
  return {
    ...values,
    ...(rows && {
      ingredients: rows.map((row) =>
        row.kind === 'ingredient' && row.ingredientId && !foods.has(row.ingredientId)
          ? { ...row, ingredientId: null }
          : row,
      ),
    }),
    ...(origins && { origins: origins.filter((origin) => where.has(origin.placeId)) }),
    ...(themeIds && { themeIds: themeIds.filter((id) => about.has(id)) }),
  };
}

/**
 * Of the photo files stored while working on a draft, those nothing uses: no recipe, nothing in
 * the recycle bin and no other draft. Only these may be deleted.
 */
export function freePhotoFiles(db: AppDb, paths: readonly string[]): string[] {
  if (paths.length === 0) return [];
  const wanted = [...new Set(paths)];
  const used = new Set([
    ...db
      .select({ uri: photos.uriLocal })
      .from(photos)
      .where(inArray(photos.uriLocal, wanted))
      .all()
      .map((row) => row.uri),
    ...db
      .select({ payload: trashItems.payload })
      .from(trashItems)
      .all()
      .flatMap((row) => trashPhotoUris(row.payload)),
  ]);
  const drafts = db.select({ payload: recipeDrafts.payload }).from(recipeDrafts).all();
  return wanted.filter(
    (path) => !used.has(path) && !drafts.some((draft) => draft.payload.includes(path)),
  );
}
