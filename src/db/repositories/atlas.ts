import { asc, sql } from 'drizzle-orm';

import type { Language } from '@/i18n/languages';
import { places, themes } from '../schema/tables';
import type { AppDb } from '../types';
import { localizedName, normalizeForSearch } from './ingredients';

export type PlaceRow = typeof places.$inferSelect;
export type ThemeRow = typeof themes.$inferSelect;

export function listPlaces(db: AppDb): PlaceRow[] {
  return db.select().from(places).orderBy(asc(places.id)).all();
}

/** Themes grouped by type, in the curated seed order. */
export function listThemes(db: AppDb): ThemeRow[] {
  return db
    .select()
    .from(themes)
    .orderBy(asc(themes.type), sql`rowid`)
    .all();
}

/** In-memory view of the place hierarchy (a few hundred rows). */
export type PlaceIndex = {
  byId: ReadonlyMap<string, PlaceRow>;
  children: ReadonlyMap<string | null, PlaceRow[]>;
};

export function indexPlaces(all: readonly PlaceRow[], language: Language): PlaceIndex {
  const byId = new Map(all.map((place) => [place.id, place]));
  const children = new Map<string | null, PlaceRow[]>();
  for (const place of all) {
    const list = children.get(place.parentId) ?? [];
    list.push(place);
    children.set(place.parentId, list);
  }
  // Countries: the ones in depth first (Germany, Italy), then alphabetical.
  // Everything below: higher levels first, then alphabetical.
  const levelRank = { country: 0, region: 1, province_area: 2, city_town: 3 } as const;
  const depth = (place: PlaceRow) => (children.get(place.id)?.length ?? 0) > 0;
  for (const [parent, list] of children) {
    list.sort((a, b) => {
      if (parent === null && depth(a) !== depth(b)) return depth(a) ? -1 : 1;
      return (
        levelRank[a.level] - levelRank[b.level] ||
        localizedName(a.names, language).localeCompare(localizedName(b.names, language), language)
      );
    });
  }
  return { byId, children };
}

/** Root to place, e.g. Italy > Sardinia > Gallura > Tempio Pausania. */
export function placePath(index: PlaceIndex, id: string): PlaceRow[] {
  const path: PlaceRow[] = [];
  let current = index.byId.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId ? index.byId.get(current.parentId) : undefined;
  }
  return path;
}

export function placePathLabel(index: PlaceIndex, id: string, language: Language): string {
  return placePath(index, id)
    .map((place) => localizedName(place.names, language))
    .join(' › ');
}

/**
 * Places whose name in any language, or local name, matches the query.
 * Prefix matches and names in the UI language rank first; at equal rank the
 * bigger place (country before town) wins.
 */
export function searchPlaces(
  index: PlaceIndex,
  query: string,
  language: Language,
  limit = 30,
): PlaceRow[] {
  const needle = normalizeForSearch(query);
  if (needle.length < 2) return [];
  const levelRank = { country: 0, region: 1, province_area: 2, city_town: 3 } as const;
  const scored: { place: PlaceRow; score: number }[] = [];
  for (const place of index.byId.values()) {
    let best = Infinity;
    for (const [lang, name] of Object.entries(place.names)) {
      if (!name) continue;
      const hay = normalizeForSearch(name);
      const penalty = lang === language ? 0 : 10;
      if (hay === needle) best = Math.min(best, penalty);
      else if (hay.startsWith(needle)) best = Math.min(best, penalty + 1);
      else if (hay.split(/[\s'-]+/).some((word) => word.startsWith(needle)))
        best = Math.min(best, penalty + 2);
      else if (hay.includes(needle)) best = Math.min(best, penalty + 3);
    }
    if (best < Infinity) scored.push({ place, score: best });
  }
  return scored
    .sort((a, b) => a.score - b.score || levelRank[a.place.level] - levelRank[b.place.level])
    .slice(0, limit)
    .map((entry) => entry.place);
}
