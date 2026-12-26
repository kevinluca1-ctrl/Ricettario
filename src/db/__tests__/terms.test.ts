/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { createRecipe, getRecipe, listRecipeFacets } from '../repositories/recipes';
import {
  findOrCreateTerm,
  findTermByName,
  hideTerm,
  listTerms,
  migrateRecipeTermsToIds,
  searchTerms,
  termLabel,
  unknownTermLabel,
} from '../repositories/terms';
import { appMeta, terms } from '../schema/tables';
import { TAG_GROUPS } from '../schema/types';
import { runSeed } from '../seed';
import { TERM_SEED } from '../seed/terms';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

describe('term seed', () => {
  it('has unique, well-formed ids and all three languages', () => {
    const ids = TERM_SEED.map((term) => term.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const term of TERM_SEED) {
      expect(term.id).toMatch(new RegExp(`^${term.kind}\\.[a-z0-9_]+$`));
      expect(term.names.de && term.names.en && term.names.it).toBeTruthy();
    }
  });

  it('covers every kind generously and every tag group', () => {
    const count = (kind: string) => TERM_SEED.filter((term) => term.kind === kind).length;
    expect(count('course')).toBeGreaterThanOrEqual(15);
    expect(count('cuisine')).toBeGreaterThanOrEqual(30);
    expect(count('tag')).toBeGreaterThanOrEqual(70);
    for (const group of TAG_GROUPS) {
      expect(TERM_SEED.some((term) => term.group === group)).toBe(true);
    }
  });

  it('has no duplicate names within a kind and language', () => {
    for (const lang of ['de', 'en', 'it'] as const) {
      for (const kind of ['course', 'cuisine', 'tag'] as const) {
        const names = TERM_SEED.filter((t) => t.kind === kind).map((t) =>
          t.names[lang].toLowerCase(),
        );
        expect(new Set(names).size).toBe(names.length);
      }
    }
  });
});

describe('terms repository', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('labels terms in the UI language', () => {
    const italian = listTerms(db, 'cuisine').find((term) => term.id === 'cuisine.italian');
    expect(italian && termLabel(italian, 'de')).toBe('Italienisch');
    expect(italian && termLabel(italian, 'it')).toBe('Italiana');
  });

  it('finds names in any language, ignoring case and accents', () => {
    const all = listTerms(db);
    expect(findTermByName(all, 'cuisine', 'ITALIENISCH')?.id).toBe('cuisine.italian');
    expect(findTermByName(all, 'tag', 'cibo confortante')?.id).toBe('tag.comfort_food');
    expect(findTermByName(all, 'course', 'Italienisch')).toBeUndefined();
  });

  it('searches with UI-language prefix matches first', () => {
    const results = searchTerms(listTerms(db), 'course', 'pri', 'it').map((term) => term.id);
    expect(results[0]).toBe('course.first_course');
    expect(searchTerms(listTerms(db), 'tag', '', 'en').length).toBe(
      TERM_SEED.filter((term) => term.kind === 'tag').length,
    );
  });

  it('reuses a library term instead of creating a duplicate', () => {
    expect(findOrCreateTerm(db, 'tag', ' veloce ', 'de')).toBe('tag.under_30_min');
    expect(listTerms(db, 'tag').length).toBe(TERM_SEED.filter((t) => t.kind === 'tag').length);
  });

  it('creates a custom term once and lists it after the seeded ones', () => {
    const id = findOrCreateTerm(db, 'tag', 'Nonna Pina', 'it');
    expect(id).toMatch(/^tag\.custom\./);
    expect(findOrCreateTerm(db, 'tag', 'nonna pina', 'de')).toBe(id);
    const tags = listTerms(db, 'tag');
    expect(tags.at(-1)).toMatchObject({ id, isSeeded: false, names: { it: 'Nonna Pina' } });
    // Typed in lowercase, stored with a capital first letter.
    const lower = findOrCreateTerm(db, 'cuisine', 'cucina gallurese', 'it');
    expect(listTerms(db, 'cuisine').find((t) => t.id === lower)?.names.it).toBe('Cucina gallurese');
  });

  it('hides custom terms from search but not seeded ones', () => {
    const id = findOrCreateTerm(db, 'cuisine', 'Gallurese', 'it');
    hideTerm(db, id);
    hideTerm(db, 'cuisine.italian');
    const visible = searchTerms(listTerms(db), 'cuisine', '', 'it').map((term) => term.id);
    expect(visible).not.toContain(id);
    expect(visible).toContain('cuisine.italian');
    // Typing it again brings it back.
    expect(findOrCreateTerm(db, 'cuisine', 'gallurese', 'it')).toBe(id);
    expect(searchTerms(listTerms(db), 'cuisine', 'gall', 'it').map((t) => t.id)).toEqual([id]);
  });

  it('converts free-text values from before the library into term ids', async () => {
    const fresh = await createTestDb();
    // Simulate an install that only had seed version 1 (no term library yet).
    const recipeId = createRecipe(
      fresh,
      {
        title: 'Seadas',
        cuisine: 'Italienisch',
        course: 'Dolce',
        tags: ['schnell', 'Nonna', 'schnell'],
      },
      { languageOriginal: 'de' },
    );
    fresh.insert(appMeta).values({ key: 'seed_version', value: '1' }).run();

    runSeed(fresh);

    const recipe = getRecipe(fresh, recipeId)?.recipe;
    expect(recipe?.cuisine).toBe('cuisine.italian');
    expect(recipe?.course).toMatch(/^course\.custom\./);
    expect(recipe?.tags[0]).toBe('tag.under_30_min');
    expect(recipe?.tags).toHaveLength(2);
    const nonna = fresh
      .select()
      .from(terms)
      .where(eq(terms.id, recipe?.tags[1] ?? ''))
      .get();
    expect(nonna?.names).toEqual({ de: 'Nonna' });
    expect(listRecipeFacets(fresh).cuisines).toEqual(['cuisine.italian']);
    // Running again changes nothing.
    expect(migrateRecipeTermsToIds(fresh)).toBe(0);
  });
});

describe('equipment library', () => {
  it('has special equipment in four groups and leaves out the basics', () => {
    const equipment = TERM_SEED.filter((term) => term.kind === 'appliance');
    expect(equipment.length).toBeGreaterThanOrEqual(50);
    expect(new Set(equipment.map((term) => term.group))).toEqual(
      new Set(['heat', 'electric', 'baking', 'tools']),
    );
    const ids = equipment.map((term) => term.id);
    expect(ids).toContain('appliance.convection_oven');
    for (const basic of [
      'stove',
      'camping_stove',
      'oven',
      'knife',
      'cutting_board',
      'pot',
      'pan',
    ]) {
      expect(ids).not.toContain(`appliance.${basic}`);
    }
  });
});

it('shows an id it does not know as words, and free text as it is', () => {
  expect(unknownTermLabel('course.side_dish')).toBe('Side dish');
  expect(unknownTermLabel('Cucina di nonna')).toBe('Cucina di nonna');
  expect(unknownTermLabel('St. Gallen')).toBe('St. Gallen');
});
