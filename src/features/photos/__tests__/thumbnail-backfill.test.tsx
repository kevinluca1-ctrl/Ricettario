import { act, render, waitFor } from '@testing-library/react-native';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe, listRecipes } from '@/db/repositories/recipes';
import { photos } from '@/db/schema/tables';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { thumbPathFor } from '@/lib/photoSize';
import { photoFilesChanged } from '../photoFilesRevision';
import { useThumbnailBackfill } from '../useThumbnailBackfill';

jest.mock('@/lib/photoFiles', () => ({ createThumbnail: jest.fn(), photoFileExists: () => true }));

type Make = (stored: string) => Promise<string>;

function Backfill({ make }: { make: Make }) {
  useThumbnailBackfill(make);
  return null;
}

async function setup() {
  const db = await createTestDb();
  runSeed(db);
  const recipeId = createRecipe(db, { title: 'Culurgiones' });
  addRecipePhotos(db, recipeId, [
    { path: 'photos/a.jpg', width: 1600, height: 1200 },
    { path: 'photos/broken.jpg', width: 1600, height: 1200 },
    { path: 'photos/c.jpg', thumbPath: 'photos/thumbs/c.jpg', width: 800, height: 600 },
  ]);
  return db;
}

function thumbs(db: AppDb): Record<string, string | null> {
  return Object.fromEntries(
    db
      .select()
      .from(photos)
      .all()
      .map((row) => [row.uriLocal, row.thumbUri]),
  );
}

describe('thumbnail backfill', () => {
  it('makes thumbnails for photos without one and skips unreadable photos', async () => {
    const db = await setup();
    const make = jest.fn<Promise<string>, [string]>(async (stored) => {
      if (stored.includes('broken')) throw new Error('unreadable');
      return thumbPathFor(stored);
    });
    await render(
      <StaticDatabaseProvider db={db}>
        <Backfill make={make} />
      </StaticDatabaseProvider>,
    );
    await waitFor(() => expect(thumbs(db)['photos/a.jpg']).toBe('photos/thumbs/a.jpg'));
    expect(thumbs(db)).toEqual({
      'photos/a.jpg': 'photos/thumbs/a.jpg',
      'photos/broken.jpg': null,
      'photos/c.jpg': 'photos/thumbs/c.jpg',
    });
    // The photo that already had one is never redone; the broken one is tried once.
    expect(make.mock.calls.map(([stored]) => stored).sort()).toEqual([
      'photos/a.jpg',
      'photos/broken.jpg',
    ]);
  });

  it('gives the list the thumbnail of the cover', async () => {
    const db = await setup();
    const make: Make = async (stored) => thumbPathFor(stored);
    await render(
      <StaticDatabaseProvider db={db}>
        <Backfill make={make} />
      </StaticDatabaseProvider>,
    );
    await waitFor(() => expect(listRecipes(db)[0]?.coverThumbUri).toBe('photos/thumbs/a.jpg'));
  });

  // Phone bug: the files were missing when the app started, so making thumbnails failed.
  // A restore brought the files back, but the failed photos were not tried again and the
  // list kept showing empty covers until the app was restarted.
  it('tries failed photos again once the photo files have changed', async () => {
    const db = await setup();
    let restored = false;
    const make = jest.fn<Promise<string>, [string]>(async (stored) => {
      if (stored.includes('broken') && !restored) throw new Error('missing file');
      return thumbPathFor(stored);
    });
    await render(
      <StaticDatabaseProvider db={db}>
        <Backfill make={make} />
      </StaticDatabaseProvider>,
    );
    await waitFor(() => expect(thumbs(db)['photos/a.jpg']).toBe('photos/thumbs/a.jpg'));
    expect(thumbs(db)['photos/broken.jpg']).toBeNull();

    restored = true;
    await act(async () => photoFilesChanged());

    await waitFor(() => expect(thumbs(db)['photos/broken.jpg']).toBe('photos/thumbs/broken.jpg'));
  });

  // Phone bug (2026-12-19): after a restore the list showed blank covers for photos whose
  // thumbnail was recorded but whose file was not there. They are forgotten and made again.
  it('makes a thumbnail again when its recorded file is gone', async () => {
    const db = await setup();
    const make = jest.fn<Promise<string>, [string]>(async (stored) => thumbPathFor(stored));
    const exists = (path: string) => path !== 'photos/thumbs/c.jpg';
    function WithExists() {
      useThumbnailBackfill(make, exists);
      return null;
    }
    await render(
      <StaticDatabaseProvider db={db}>
        <WithExists />
      </StaticDatabaseProvider>,
    );
    await waitFor(() =>
      expect(make.mock.calls.map(([stored]) => stored)).toContain('photos/c.jpg'),
    );
    await waitFor(() => expect(thumbs(db)['photos/c.jpg']).toBe('photos/thumbs/c.jpg'));
  });
});
