/** @jest-environment node */
import JSZip from 'jszip';

import { listMyCollections, saveMyCollection } from '@/db/repositories/discover';
import {
  BACKUP_FORMAT,
  BackupError,
  createBackupZip,
  openBackupZip,
  orphanedPhotos,
  photoFilesToBackup,
  restoreSnapshot,
  snapshot,
  SCHEMA_VERSION,
  withoutPhotos,
} from '../backup/backup';
import { addRecipePhotos } from '../repositories/photos';
import { listRecipeFacets, createRecipe, getRecipe, listRecipes } from '../repositories/recipes';
import { findOrCreateTerm, listTerms } from '../repositories/terms';
import { createVariant } from '../repositories/variants';
import { runSeed } from '../seed';
import { TERM_SEED } from '../seed/terms';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

const bytes = (text: string) => new TextEncoder().encode(text);

async function fillArchive(db: AppDb) {
  const custom = findOrCreateTerm(db, 'tag', 'Nonna Pina', 'it');
  const parent = createRecipe(
    db,
    {
      title: 'Seadas',
      spiceLevel: 3,
      cuisine: 'cuisine.italian',
      course: 'course.dessert',
      tags: ['tag.traditional', custom],
      ingredients: [
        {
          rawText: 'Semola',
          quantity: 500,
          unit: 'g',
          ingredientId: 'semolina',
          groupLabel: 'Dough',
        },
        { rawText: 'Pecorino fresco', quantity: 400, unit: 'g', groupLabel: 'Filling' },
        { rawText: 'Miele di corbezzolo', unit: 'to_taste', ingredientId: 'corbezzolo_honey' },
      ],
      steps: [
        {
          text: 'Make the dough.',
          durationSec: 1800,
          timer: true,
          photos: [{ path: 'photos/dough.jpg', width: 1200, height: 900 }],
        },
        { text: 'Fry.', temperatureC: 175 },
      ],
      origins: [
        { placeId: 'it.sardegna.barbagia' },
        { placeId: 'it.sardegna.ogliastra', role: 'popular_in' },
      ],
      themeIds: ['carnival', 'pastoral'],
    },
    { now: () => 100, languageOriginal: 'it' },
  );
  addRecipePhotos(db, parent, [
    { path: 'photos/cover.jpg', width: 1600, height: 1200 },
    { path: 'photos/step.jpg', width: 1200, height: 1600 },
    {
      path: 'photos/commons.jpg',
      width: 800,
      height: 600,
      attribution: {
        source: 'wikimedia',
        license: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0',
        author: 'Jane Doe',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Seadas.jpg',
      },
    },
  ]);
  const variant = createVariant(
    db,
    parent,
    {
      variantType: 'personal',
      title: 'Seadas with lemon',
      variantSummary: 'lemon zest',
      photos: [
        { path: 'photos/cover2.jpg', width: 1600, height: 1200 },
        { path: 'photos/step2.jpg', width: 1200, height: 1600 },
      ],
      stepPhotos: [[{ path: 'photos/dough2.jpg', width: 1200, height: 900 }], []],
    },
    () => 200,
  );
  saveMyCollection(
    db,
    null,
    {
      name: 'Sundays',
      kind: 'picked',
      cuisines: [],
      courses: [],
      ingredientIds: [],
      maxMinutes: null,
      dietIds: [],
      recipeIds: [parent],
    },
    300,
  );
  return { parent, variant, custom };
}

function imagesFor(db: AppDb) {
  return new Map(photoFilesToBackup(db).map(({ name }) => [name, bytes(`jpeg:${name}`)] as const));
}

describe('backup and restore', () => {
  let source: AppDb;

  beforeEach(async () => {
    source = await createTestDb();
    runSeed(source);
  });

  it('round-trips the whole archive into a fresh install', async () => {
    const { parent, variant } = await fillArchive(source);
    const zipBytes = await createBackupZip(snapshot(source), imagesFor(source), {
      appVersion: '1.0.0',
      now: () => 42,
    });

    const fresh = await createTestDb();
    runSeed(fresh);
    const opened = await openBackupZip(zipBytes);
    expect(opened.manifest).toMatchObject({
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      createdAt: 42,
      counts: { recipes: 2, photos: 7 },
    });
    expect(new TextDecoder().decode(await opened.images.get('cover.jpg')!.read())).toBe(
      'jpeg:cover.jpg',
    );

    restoreSnapshot(fresh, opened.data);

    expect(snapshot(fresh)).toEqual(snapshot(source));
    expect(listMyCollections(fresh)).toMatchObject([{ name: 'Sundays', recipeIds: [parent] }]);
    expect(getRecipe(fresh, parent)).toEqual(getRecipe(source, parent));
    expect(getRecipe(fresh, variant)?.parent?.id).toBe(parent);
    expect(getRecipe(fresh, parent)?.steps[0]?.photos.map((p) => p.uriLocal)).toEqual([
      'photos/dough.jpg',
    ]);
    expect(new TextDecoder().decode(await opened.images.get('dough2.jpg')!.read())).toBe(
      'jpeg:dough2.jpg',
    );
    expect(listRecipes(fresh, { placeId: 'it.sardegna', themeId: 'carnival' })).toHaveLength(2);
    expect(listTerms(fresh, 'tag').filter((term) => !term.isSeeded)).toHaveLength(1);
    expect(listRecipeFacets(fresh).spiceLevels).toEqual([3]);
  });

  it('replaces what was there and reports photos that are no longer used', async () => {
    await fillArchive(source);
    const zipBytes = await createBackupZip(snapshot(source), imagesFor(source), {
      appVersion: '1',
    });

    const target = await createTestDb();
    runSeed(target);
    const old = createRecipe(target, { title: 'Old recipe' });
    addRecipePhotos(target, old, [{ path: 'photos/old.jpg', width: 1, height: 1 }]);
    findOrCreateTerm(target, 'cuisine', 'Old custom cuisine', 'de');

    const opened = await openBackupZip(zipBytes);
    const { previousPhotos } = restoreSnapshot(target, opened.data);

    expect(
      listRecipes(target)
        .map((r) => r.title)
        .sort(),
    ).toEqual(['Seadas', 'Seadas with lemon']);
    expect(orphanedPhotos(previousPhotos, opened.data)).toEqual(['photos/old.jpg']);
    // Seed data stays; only the user's own terms are replaced.
    expect(listTerms(target).filter((term) => term.isSeeded)).toHaveLength(TERM_SEED.length);
    expect(
      listTerms(target, 'cuisine').some((term) => term.names.de === 'Old custom cuisine'),
    ).toBe(false);
  });

  it('restores an empty archive', async () => {
    const zipBytes = await createBackupZip(snapshot(source), new Map(), { appVersion: '1' });
    const target = await createTestDb();
    runSeed(target);
    createRecipe(target, { title: 'Gone after restore' });
    restoreSnapshot(target, (await openBackupZip(zipBytes)).data);
    expect(listRecipes(target)).toEqual([]);
  });

  it('rolls back completely when the data is broken', async () => {
    await fillArchive(source);
    const data = snapshot(source);
    // A step that points to a recipe that is not in the backup.
    data.tables.recipe_steps = [
      ...(data.tables.recipe_steps ?? []),
      {
        id: 'orphan',
        recipeId: 'missing',
        orderIndex: 0,
        text: 'x',
        ingredientRefs: [],
        timer: false,
      },
    ];
    const target = await createTestDb();
    runSeed(target);
    const keep = createRecipe(target, { title: 'Still here' });

    expect(() => restoreSnapshot(target, data)).toThrow(BackupError);
    expect(listRecipes(target).map((r) => r.id)).toEqual([keep]);
  });

  it('refuses files that are not backups or come from a newer app', async () => {
    await expect(openBackupZip(bytes('not a zip'))).rejects.toMatchObject({ reason: 'notABackup' });

    const other = new JSZip();
    other.file('hello.txt', 'hi');
    await expect(
      openBackupZip(await other.generateAsync({ type: 'uint8array' })),
    ).rejects.toMatchObject({
      reason: 'notABackup',
    });

    const zipBytes = await createBackupZip(snapshot(source), new Map(), { appVersion: '9' });
    const newer = await JSZip.loadAsync(zipBytes);
    const manifest = JSON.parse(await newer.file('manifest.json')!.async('string'));
    newer.file('manifest.json', JSON.stringify({ ...manifest, schemaVersion: SCHEMA_VERSION + 1 }));
    await expect(
      openBackupZip(await newer.generateAsync({ type: 'uint8array' })),
    ).rejects.toMatchObject({
      reason: 'newerVersion',
    });
  });

  it('refuses a backup with a missing photo file', async () => {
    await fillArchive(source);
    const images = imagesFor(source);
    images.delete('step.jpg');
    const zipBytes = await createBackupZip(snapshot(source), images, { appVersion: '1' });
    await expect(openBackupZip(zipBytes)).rejects.toMatchObject({ reason: 'missingImage' });
  });

  // Phone bug: one photo row pointed to a file that was gone, and the export stopped.
  it('leaves out photos whose file is gone, so the rest can still be backed up', async () => {
    const { parent } = await fillArchive(source);
    const coverName = 'cover.jpg';
    const images = imagesFor(source);
    images.delete(coverName);

    const before = snapshot(source);
    const coverRow = before.tables.photos?.find((row) => row.uriLocal === `photos/${coverName}`);
    expect(before.tables.recipes?.find((row) => row.id === parent)?.coverPhotoId).toBe(
      coverRow?.id,
    );

    const data = withoutPhotos(before, new Set([coverName]));
    expect(data.tables.photos?.map((row) => row.uriLocal)).not.toContain(`photos/${coverName}`);
    expect(data.tables.photos).toHaveLength(6);
    const parentRow = data.tables.recipes?.find((row) => row.id === parent);
    expect(parentRow?.coverPhotoId).toBeNull();

    const opened = await openBackupZip(await createBackupZip(data, images, { appVersion: '1' }));
    expect(opened.manifest.counts.photos).toBe(6);
    const fresh = await createTestDb();
    runSeed(fresh);
    restoreSnapshot(fresh, opened.data);
    expect(listRecipes(fresh)).toHaveLength(2);
  });

  it('keeps the data unchanged when no photo is missing', async () => {
    await fillArchive(source);
    const data = snapshot(source);
    expect(withoutPhotos(data, new Set())).toEqual(data);
  });

  it('normalises legacy absolute photo paths', async () => {
    const id = createRecipe(source, { title: 'Old style' });
    addRecipePhotos(source, id, [
      { path: 'file:///data/user/0/app/files/abc.jpg', width: 1, height: 1 },
    ]);
    expect(photoFilesToBackup(source)).toEqual([
      { stored: 'file:///data/user/0/app/files/abc.jpg', name: 'abc.jpg' },
    ]);
    expect(snapshot(source).tables.photos?.[0]?.uriLocal).toBe('photos/abc.jpg');
  });
});
