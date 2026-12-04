/** @jest-environment node */
import { snapshot } from '@/db/backup/backup';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe } from '@/db/repositories/recipes';
import { createTestDb } from '@/db/testing/testDb';
import { photoResize, THUMB_MAX_EDGE, thumbPathFor } from '../photoSize';

describe('thumbnails', () => {
  it('live in the thumbs folder under the photo file name', () => {
    expect(thumbPathFor('photos/abc.jpg')).toBe('photos/thumbs/abc.jpg');
    expect(thumbPathFor('abc.jpg')).toBe('photos/thumbs/abc.jpg');
  });

  it('shrink the longest edge to the thumbnail size', () => {
    expect(photoResize(1600, 1200, THUMB_MAX_EDGE)).toEqual({ width: 512 });
    expect(photoResize(900, 1600, THUMB_MAX_EDGE)).toEqual({ height: 512 });
    expect(photoResize(400, 300, THUMB_MAX_EDGE)).toBeNull();
  });

  it('are left out of backups, so a restore makes them again', async () => {
    const db = await createTestDb();
    const id = createRecipe(db, { title: 'Seadas' });
    addRecipePhotos(db, id, [
      { path: 'photos/a.jpg', thumbPath: 'photos/thumbs/a.jpg', width: 10, height: 10 },
    ]);
    expect(snapshot(db).tables.photos?.[0]?.thumbUri).toBeNull();
  });
});
