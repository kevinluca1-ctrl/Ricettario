/** @jest-environment node */
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe } from '@/db/repositories/recipes';
import { photos } from '@/db/schema/tables';
import { createTestDb } from '@/db/testing/testDb';
import { photoHealth, repairThumbnails } from '../photoHealth';

async function setup() {
  const db = await createTestDb();
  const id = createRecipe(db, { title: 'Caprese' });
  addRecipePhotos(db, id, [
    { path: 'photos/ok.jpg', thumbPath: 'photos/thumbs/ok.jpg', width: 10, height: 10 },
    { path: 'photos/nothumb.jpg', width: 10, height: 10 },
    {
      path: 'photos/lostthumb.jpg',
      thumbPath: 'photos/thumbs/lostthumb.jpg',
      width: 10,
      height: 10,
    },
    { path: 'photos/gone.jpg', thumbPath: 'photos/thumbs/gone.jpg', width: 10, height: 10 },
  ]);
  return db;
}

const present = new Set([
  'photos/ok.jpg',
  'photos/thumbs/ok.jpg',
  'photos/nothumb.jpg',
  'photos/lostthumb.jpg',
]);
const exists = (path: string) => present.has(path);

describe('photo health', () => {
  it('counts photos without a thumbnail, lost thumbnail files and lost photo files', async () => {
    const db = await setup();
    expect(photoHealth(db, exists)).toEqual({
      total: 4,
      photoMissing: 1,
      thumbnailPending: 1,
      thumbnailFileMissing: 2,
    });
  });

  it('forgets only thumbnails whose file is gone, so they are made again', async () => {
    const db = await setup();
    expect(repairThumbnails(db, exists)).toBe(2);
    const byPath = Object.fromEntries(
      db
        .select()
        .from(photos)
        .all()
        .map((row) => [row.uriLocal, row.thumbUri]),
    );
    expect(byPath).toEqual({
      'photos/ok.jpg': 'photos/thumbs/ok.jpg',
      'photos/nothumb.jpg': null,
      'photos/lostthumb.jpg': null,
      'photos/gone.jpg': null,
    });
    expect(repairThumbnails(db, exists)).toBe(0);
  });
});
