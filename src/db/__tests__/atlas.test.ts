/** @jest-environment node */
import {
  indexPlaces,
  listPlaces,
  placePath,
  placePathLabel,
  searchPlaces,
} from '../repositories/atlas';
import { createRecipe, listRecipes } from '../repositories/recipes';
import { runSeed } from '../seed';
import { PLACE_SEED } from '../seed/places';
import { themes } from '../schema/tables';
import { THEME_SEED } from '../seed/themes';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const LEVEL_RANK = { country: 0, region: 1, province_area: 2, city_town: 3 } as const;

describe('place seed', () => {
  const byId = new Map(PLACE_SEED.map((place) => [place.id, place]));

  it('has unique ids, all languages and parents listed before children', () => {
    expect(byId.size).toBe(PLACE_SEED.length);
    const seen = new Set<string>();
    for (const place of PLACE_SEED) {
      expect(place.names.de && place.names.en && place.names.it).toBeTruthy();
      if (place.parentId) expect(seen.has(place.parentId)).toBe(true);
      seen.add(place.id);
    }
  });

  it('never puts a place above a bigger one', () => {
    for (const place of PLACE_SEED) {
      const parent = place.parentId ? byId.get(place.parentId) : undefined;
      if (parent) expect(LEVEL_RANK[place.level]).toBeGreaterThan(LEVEL_RANK[parent.level]);
      else expect(place.level).toBe('country');
    }
  });

  it('covers Germany, Italy and Sardinia in depth', () => {
    const under = (prefix: string, level: string) =>
      PLACE_SEED.filter((p) => p.id.startsWith(`${prefix}.`) && p.level === level).length;
    expect(under('de', 'region')).toBe(16);
    expect(under('it', 'region')).toBe(20);
    expect(under('it.sardegna', 'province_area')).toBeGreaterThanOrEqual(20);
    expect(byId.get('it.sardegna.gallura.tempio_pausania')?.names.local).toBe('Tempiu');
  });
});

describe('theme seed', () => {
  it('has unique ids, all languages and valid months and places', () => {
    const ids = THEME_SEED.map((theme) => theme.id);
    expect(new Set(ids).size).toBe(ids.length);
    const placeIds = new Set(PLACE_SEED.map((place) => place.id));
    for (const theme of THEME_SEED) {
      expect(theme.names.de && theme.names.en && theme.names.it).toBeTruthy();
      for (const month of theme.months ?? []) expect(month >= 1 && month <= 12).toBe(true);
      if (theme.placeId) expect(placeIds.has(theme.placeId)).toBe(true);
    }
    expect(ids).toEqual(
      expect.arrayContaining(['christmas', 'cucina_povera', 'easter', 'ancient_rome']),
    );
  });
});

describe('atlas repository', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('loads the seed into the database', () => {
    expect(listPlaces(db)).toHaveLength(PLACE_SEED.length);
    // Tags since the merged library, but the old entries stay (docs/adr/0040).
    expect(db.select().from(themes).all()).toHaveLength(THEME_SEED.length);
  });

  it('builds paths and labels in the UI language', () => {
    const index = indexPlaces(listPlaces(db), 'it');
    expect(placePath(index, 'it.sardegna.gallura.tempio_pausania').map((p) => p.id)).toEqual([
      'it',
      'it.sardegna',
      'it.sardegna.gallura',
      'it.sardegna.gallura.tempio_pausania',
    ]);
    expect(placePathLabel(indexPlaces(listPlaces(db), 'de'), 'it.sardegna.gallura', 'de')).toBe(
      'Italien › Sardinien › Gallura',
    );
    expect(placePath(index, 'nowhere')).toEqual([]);
  });

  it('lists in-depth countries first and children by level', () => {
    const index = indexPlaces(listPlaces(db), 'en');
    const roots = index.children.get(null)?.map((p) => p.id) ?? [];
    expect(roots.slice(0, 3)).toEqual(['at', 'de', 'it']);
    const sardinia = index.children.get('it.sardegna')?.map((p) => p.level) ?? [];
    expect(sardinia.indexOf('city_town')).toBeGreaterThan(sardinia.lastIndexOf('province_area'));
  });

  it('searches every language and local names', () => {
    const index = indexPlaces(listPlaces(db), 'en');
    expect(searchPlaces(index, 'sardin', 'en')[0]?.id).toBe('it.sardegna');
    expect(searchPlaces(index, 'Sardegna', 'en')[0]?.id).toBe('it.sardegna');
    expect(searchPlaces(index, 'casteddu', 'en')[0]?.id).toBe('it.sardegna.cagliari');
    expect(searchPlaces(index, 'munchen', 'de')[0]?.id).toBe('de.bayern.muenchen');
    expect(searchPlaces(index, 'g', 'en')).toEqual([]);
  });

  it('finds a Gallura recipe when filtering by Italy or Sardinia', () => {
    const id = createRecipe(db, {
      title: 'Zuppa gallurese',
      origins: [{ placeId: 'it.sardegna.gallura' }],
      tags: ['tag.christmas', 'tag.cucina_povera'],
    });
    createRecipe(db, { title: 'Stollen', origins: [{ placeId: 'de.sachsen.dresden' }] });
    for (const placeId of ['it', 'it.sardegna', 'it.sardegna.gallura']) {
      expect(listRecipes(db, { placeId }).map((r) => r.id)).toEqual([id]);
    }
    expect(listRecipes(db, { placeId: 'it.sardegna.gallura.olbia' })).toEqual([]);
    expect(listRecipes(db, { tag: 'tag.christmas', placeId: 'it' }).map((r) => r.id)).toEqual([id]);
    expect(listRecipes(db, { tag: 'tag.cucina_povera' }).map((r) => r.id)).toEqual([id]);
    expect(listRecipes(db, { tag: 'tag.easter', placeId: 'it' })).toEqual([]);
  });
});
