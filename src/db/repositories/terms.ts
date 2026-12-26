import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import type { Language } from '@/i18n/languages';
import { newId } from '@/lib/id';
import { recipes, terms } from '../schema/tables';
import { isMergedTag, otherTagNames } from '../seed/oldTags';
import type { TermKind } from '../schema/types';
import type { AppDb } from '../types';
import { localizedName, normalizeForSearch } from './ingredients';

export type TermRow = typeof terms.$inferSelect;

/**
 * Library terms in picker order: seeded terms first in their curated order, then custom ones.
 * Tags that became part of another one stay in the table, but nobody sees them any more.
 */
export function listTerms(db: AppDb, kind?: TermKind): TermRow[] {
  return db
    .select()
    .from(terms)
    .where(kind ? eq(terms.kind, kind) : undefined)
    .orderBy(asc(terms.kind), desc(terms.isSeeded), asc(terms.sortOrder), asc(terms.id))
    .all()
    .filter((term) => !isMergedTag(term.id));
}

/** What a term is found by: its name in every language, and what it was called before. */
const namesOf = (term: TermRow): string[] => [
  ...Object.values(term.names).filter((name): name is string => !!name),
  ...otherTagNames(term.id),
];

export function termLabel(term: Pick<TermRow, 'names'>, language: Language): string {
  return localizedName(term.names, language);
}

/** "course.side_dish" as "Side dish": for ids this app does not know, say from a newer backup. */
export function unknownTermLabel(id: string): string {
  const name = /^(?:cuisine|course|tag|appliance)\.(.+)$/.exec(id)?.[1];
  if (!name) return id;
  const words = name.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Matches a typed name against every language of the term, ignoring case and accents. */
export function findTermByName(
  all: readonly TermRow[],
  kind: TermKind,
  text: string,
): TermRow | undefined {
  const needle = normalizeForSearch(text);
  if (!needle) return undefined;
  const ofKind = all.filter((term) => term.kind === kind);
  const isCalled = (names: readonly (string | undefined)[]) =>
    names.some((name) => name && normalizeForSearch(name) === needle);
  // The name of today counts more than one of before.
  return (
    ofKind.find((term) => isCalled(Object.values(term.names))) ??
    ofKind.find((term) => isCalled(namesOf(term)))
  );
}

/** Terms of one kind whose name (any language) contains the query; prefix matches first. */
export function searchTerms(
  all: readonly TermRow[],
  kind: TermKind,
  query: string,
  language: Language,
): TermRow[] {
  const needle = normalizeForSearch(query);
  const ofKind = all.filter((term) => term.kind === kind && !term.isHidden);
  if (!needle) return ofKind;
  const scored: { term: TermRow; score: number }[] = [];
  for (const term of ofKind) {
    let best = Infinity;
    for (const name of namesOf(term)) {
      const hay = normalizeForSearch(name);
      const penalty = name === term.names[language] ? 0 : 10;
      if (hay.startsWith(needle)) best = Math.min(best, penalty);
      else if (hay.split(/[\s'(,-]+/).some((word) => word.startsWith(needle)))
        best = Math.min(best, penalty + 1);
      else if (hay.includes(needle)) best = Math.min(best, penalty + 2);
    }
    if (best < Infinity) scored.push({ term, score: best });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.term.sortOrder - b.term.sortOrder)
    .map((entry) => entry.term);
}

/** Upper-cases the first letter, keeping a leading apostrophe ("'nduja" -> "'Nduja"). */
export function capitalizeFirst(text: string): string {
  const index = [...text].findIndex((char) => /\p{L}/u.test(char));
  if (index < 0) return text;
  const chars = [...text];
  chars[index] = chars[index]!.toUpperCase();
  return chars.join('');
}

/**
 * Returns the id of the term with this name, creating a custom term if the
 * library has none. The name is stored in the language it was typed in.
 */
export function findOrCreateTerm(
  db: AppDb,
  kind: TermKind,
  text: string,
  language: Language,
): string {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Term name must not be empty');
  // Labels start with a capital letter in every language ("nonna pina" -> "Nonna pina").
  const clean = capitalizeFirst(trimmed);
  const existing = findTermByName(listTerms(db, kind), kind, clean);
  if (existing) {
    if (existing.isHidden)
      db.update(terms).set({ isHidden: false }).where(eq(terms.id, existing.id)).run();
    return existing.id;
  }
  const id = `${kind}.custom.${newId()}`;
  db.insert(terms)
    .values({ id, kind, names: { [language]: clean }, isSeeded: false })
    .run();
  return id;
}

/**
 * Converts free-text cuisine, course and tags (from before the term library)
 * into term ids, matching library names where possible.
 */
export function migrateRecipeTermsToIds(db: AppDb): number {
  const known = new Set(listTerms(db).map((term) => term.id));
  const rows = db
    .select({
      id: recipes.id,
      cuisine: recipes.cuisine,
      course: recipes.course,
      tags: recipes.tags,
      languageOriginal: recipes.languageOriginal,
    })
    .from(recipes)
    .all();

  let changed = 0;
  for (const row of rows) {
    const language = (['de', 'en', 'it'] as const).find((l) => l === row.languageOriginal) ?? 'en';
    const toId = (kind: TermKind, value: string | null) =>
      value === null || known.has(value) ? value : findOrCreateTerm(db, kind, value, language);

    const cuisine = toId('cuisine', row.cuisine);
    const course = toId('course', row.course);
    const tags = [...new Set(row.tags.map((tag) => toId('tag', tag) ?? tag))];
    if (cuisine !== row.cuisine || course !== row.course || tags.join() !== row.tags.join()) {
      db.update(recipes).set({ cuisine, course, tags }).where(eq(recipes.id, row.id)).run();
      changed += 1;
    }
    for (const id of [cuisine, course, ...tags]) if (id) known.add(id);
  }
  return changed;
}

/** Hides a custom term from pickers. Recipes that use it keep it. */
export function hideTerm(db: AppDb, id: string): void {
  db.update(terms)
    .set({ isHidden: true })
    .where(and(eq(terms.id, id), eq(terms.isSeeded, false)))
    .run();
}

export function getTerms(db: AppDb, ids: readonly string[]): TermRow[] {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(terms)
    .where(inArray(terms.id, [...ids]))
    .all();
}
