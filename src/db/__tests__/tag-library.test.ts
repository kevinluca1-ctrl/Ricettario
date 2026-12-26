/** @jest-environment node */
// One library of tags in eight groups (docs/adr/0040). The themes of older versions and tags that
// said the same became part of it: no recipe may lose what it was filed under.
import { eq, sql } from 'drizzle-orm';

import { restoreSnapshot, snapshot } from '../backup/backup';
import { createRecipe, getRecipe, updateRecipe } from '../repositories/recipes';
import { findOrCreateTerm, listTerms, searchTerms } from '../repositories/terms';
import { listTrash, moveToTrash, restoreFromTrash } from '../repositories/trash';
import { recipes, recipeThemes, terms, themes } from '../schema/tables';
import { TAG_GROUPS } from '../schema/types';
import { runSeed } from '../seed';
import { convertOwnRows } from '../seed/convert';
import { currentTag, MERGED_TAGS, tagOfTheme } from '../seed/oldTags';
import { TERM_SEED } from '../seed/terms';
import { THEME_SEED } from '../seed/themes';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const TAGS = TERM_SEED.filter((term) => term.kind === 'tag');
const ids = new Set(TAGS.map((term) => term.id));

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});

const tagsOf = (id: string) => getRecipe(db, id)?.recipe.tags;

/** A recipe as an older version left it: old tag ids, and themes in their own table. */
function oldRecipe(tags: string[], themeIds: string[] = [], title = 'Pastiera'): string {
  const id = createRecipe(db, { title });
  db.update(recipes).set({ tags }).where(eq(recipes.id, id)).run();
  for (const themeId of themeIds) db.insert(recipeThemes).values({ recipeId: id, themeId }).run();
  return id;
}

describe('the library', () => {
  it('has 102 tags in eight groups', () => {
    const sizes = TAG_GROUPS.map((group) => TAGS.filter((tag) => tag.group === group).length);
    expect(Object.fromEntries(TAG_GROUPS.map((group, i) => [group, sizes[i]]))).toEqual({
      effort: 11,
      occasion: 13,
      feast: 15,
      season: 4,
      technique: 16,
      character: 9,
      main_ingredient: 19,
      history: 15,
    });
    expect(TAGS).toHaveLength(102);
  });

  it('has a place for every theme and every tag there ever was', () => {
    for (const theme of THEME_SEED) expect(ids).toContain(tagOfTheme(theme.id));
    for (const old of MERGED_TAGS) {
      expect(ids).toContain(old.into);
      expect(ids).not.toContain(old.id);
      expect(currentTag(old.id)).toBe(old.into);
    }
    expect(currentTag('tag.pasta')).toBe('tag.pasta');
  });

  it('is found by the names of before', () => {
    expect(findOrCreateTerm(db, 'tag', 'schnell', 'de')).toBe('tag.under_30_min');
    expect(findOrCreateTerm(db, 'tag', 'Batch cooking', 'en')).toBe('tag.make_ahead');
    expect(searchTerms(listTerms(db), 'tag', 'rustik', 'de').map((tag) => tag.id)).toEqual([
      'tag.hearty',
    ]);
  });
});

describe('recipes of older versions', () => {
  it('keep every theme as a tag, and doubles become one', () => {
    const id = oldRecipe(
      ['tag.quick', 'tag.under_30_min', 'tag.pasta'],
      ['easter', 'lenten_fasting'],
    );
    convertOwnRows(db);
    expect(tagsOf(id)).toEqual(['tag.under_30_min', 'tag.pasta', 'tag.easter', 'tag.lent']);
  });

  it('are converted once: a tag taken off later stays off', () => {
    const id = oldRecipe(['tag.classic'], ['christmas']);
    convertOwnRows(db);
    db.update(recipes)
      .set({ tags: ['tag.traditional'] })
      .where(eq(recipes.id, id))
      .run();
    convertOwnRows(db);
    expect(tagsOf(id)).toEqual(['tag.traditional']);
  });

  it('stay untouched when nothing has to change, their date included', () => {
    const id = oldRecipe(['tag.pasta'], ['easter']);
    db.run(sql`UPDATE recipes SET updated_at = 1000`);
    convertOwnRows(db);
    expect(getRecipe(db, id)?.recipe.updatedAt).toBe(1000);
  });

  it('keep the tags somebody made', () => {
    const own = findOrCreateTerm(db, 'tag', 'Nonna Pina', 'it');
    const id = oldRecipe([own, 'tag.bbq']);
    convertOwnRows(db);
    expect(tagsOf(id)).toEqual([own, 'tag.grilled']);
    expect(listTerms(db, 'tag').some((tag) => tag.id === own)).toBe(true);
  });

  it('use the tag of the library when an own one has the same name', () => {
    db.insert(terms)
      .values({ id: 'tag.custom.1', kind: 'tag', names: { de: 'weihnachten' }, isSeeded: false })
      .run();
    const id = oldRecipe(['tag.custom.1'], ['christmas']);
    convertOwnRows(db);
    expect(tagsOf(id)).toEqual(['tag.christmas']);
    expect(searchTerms(listTerms(db), 'tag', 'weihnachten', 'de').map((tag) => tag.id)).toEqual([
      'tag.christmas',
    ]);
  });

  it('keep a theme the app does not know, as an own tag', () => {
    db.insert(themes)
      .values({ id: 'village', type: 'festival', names: { it: 'Festa del borgo' } })
      .run();
    const id = oldRecipe([], ['village']);
    convertOwnRows(db);
    expect(tagsOf(id)).toEqual(['tag.custom.village']);
    expect(listTerms(db, 'tag').at(-1)?.names).toEqual({ it: 'Festa del borgo' });
  });

  it('come back converted from an old backup and from the recycle bin', async () => {
    const id = oldRecipe(['tag.kids'], ['birthday']);
    const backup = snapshot(db);
    const other = await createTestDb();
    runSeed(other);
    restoreSnapshot(other, backup);
    expect(getRecipe(other, id)?.recipe.tags).toEqual(['tag.family', 'tag.birthday']);

    moveToTrash(db, 'recipe', [id]);
    restoreFromTrash(
      db,
      listTrash(db).map((item) => item.id),
    );
    expect(tagsOf(id)).toEqual(['tag.family', 'tag.birthday']);
  });

  it('can be saved again afterwards', () => {
    const id = oldRecipe(['tag.slow_cooked'], ['winter']);
    convertOwnRows(db);
    updateRecipe(db, id, { title: 'Pastiera', tags: tagsOf(id) });
    expect(tagsOf(id)).toEqual(['tag.braised', 'tag.winter']);
  });
});
