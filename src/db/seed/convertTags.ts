// Moves the themes of older versions into the tags of each recipe and replaces merged tags
// (docs/adr/0040). The old entries stay in their tables; only the links move.
import { and, eq, inArray } from 'drizzle-orm';

import { normalizeForSearch } from '../repositories/ingredients';
import { listTerms } from '../repositories/terms';
import { recipes, recipeThemes, terms, themes } from '../schema/tables';
import type { AppDb } from '../types';
import { currentTags, tagOfTheme } from './oldTags';

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

/** For all recipes, or for those that have just come back. Finds nothing to do the second time. */
export function convertTags(db: AppDb, recipeIds?: readonly string[]): void {
  const only = recipeIds && [...recipeIds];
  const links = db
    .select()
    .from(recipeThemes)
    .where(only && inArray(recipeThemes.recipeId, only))
    .all();
  const library = listTerms(db, 'tag');
  const known = new Set(library.map((tag) => tag.id));
  const tagOf = new Map<string, string>();
  for (const id of new Set(links.map((link) => link.themeId))) {
    const tag = tagOfTheme(id);
    tagOf.set(id, known.has(tag) ? tag : ownTagFor(db, id));
  }
  const themesOf = new Map<string, string[]>();
  for (const { recipeId, themeId } of links) {
    themesOf.set(recipeId, [...(themesOf.get(recipeId) ?? []), tagOf.get(themeId)!]);
  }
  const twins = ownTwins(library);

  const rows = db
    .select({ id: recipes.id, tags: recipes.tags })
    .from(recipes)
    .where(only && inArray(recipes.id, only))
    .all();
  for (const row of rows) {
    const all = [...currentTags(row.tags), ...(themesOf.get(row.id) ?? [])];
    const tags = [...new Set(all.map((id) => twins.get(id) ?? id))];
    if (sameList(tags, row.tags)) continue;
    db.update(recipes).set({ tags }).where(eq(recipes.id, row.id)).run();
  }
  db.delete(recipeThemes)
    .where(only && inArray(recipeThemes.recipeId, only))
    .run();
  if (twins.size > 0) {
    db.update(terms)
      .set({ isHidden: true })
      .where(and(eq(terms.isSeeded, false), inArray(terms.id, [...twins.keys()])))
      .run();
  }
}

/** A theme this app has no tag for (nothing before could make one, a backup may still hold it). */
function ownTagFor(db: AppDb, themeId: string): string {
  const id = `tag.custom.${themeId}`;
  const names = db.select().from(themes).where(eq(themes.id, themeId)).get()?.names ?? {};
  db.insert(terms).values({ id, kind: 'tag', names, isSeeded: false }).onConflictDoNothing().run();
  return id;
}

/** Own tags that are called like one of the library, which came later: own id -> library id. */
function ownTwins(library: ReturnType<typeof listTerms>): Map<string, string> {
  const names = (tag: (typeof library)[number]) =>
    Object.values(tag.names).flatMap((name) => (name ? [normalizeForSearch(name)] : []));
  const seeded = new Map(
    library.filter((tag) => tag.isSeeded).flatMap((tag) => names(tag).map((n) => [n, tag.id])),
  );
  return new Map(
    library
      .filter((tag) => !tag.isSeeded)
      .flatMap((tag) => {
        const found = new Set(names(tag).map((name) => seeded.get(name)));
        const [twin] = found;
        // Every name it has must mean the same tag; when in doubt it stays the user's own.
        return found.size === 1 && twin ? [[tag.id, twin] as const] : [];
      }),
  );
}
