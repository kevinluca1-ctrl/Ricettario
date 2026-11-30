import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { newId } from './id';
import { isAbsoluteUri, PHOTO_DIR, PHOTO_JPEG_QUALITY, photoResize } from './photoSize';

export type StoredPhoto = { path: string; width: number; height: number };

/** Full URI for a stored photo path, for <Image source>. */
export function resolvePhotoUri(stored: string): string {
  return isAbsoluteUri(stored) ? stored : new File(Paths.document, stored).uri;
}

/**
 * Copies a picked or captured image into app storage: shrunk to the max edge,
 * re-encoded as JPEG. The original in the gallery is never touched.
 */
export async function importPhoto(
  sourceUri: string,
  size?: { width: number; height: number },
): Promise<StoredPhoto> {
  const context = ImageManipulator.manipulate(sourceUri);
  const resize = size ? photoResize(size.width, size.height) : null;
  if (resize) context.resize(resize);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: PHOTO_JPEG_QUALITY, format: SaveFormat.JPEG });

  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });
  const name = `${newId()}.jpg`;
  await new File(saved.uri).move(new File(directory, name));
  return { path: `${PHOTO_DIR}/${name}`, width: saved.width, height: saved.height };
}

/** Duplicates a stored photo, e.g. for a recipe variant, so each recipe owns its files. */
export async function copyPhotoFile(stored: string): Promise<string> {
  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });
  const name = `${newId()}.jpg`;
  await new File(resolvePhotoUri(stored)).copy(new File(directory, name));
  return `${PHOTO_DIR}/${name}`;
}

/** Best effort: a missing file is not an error. */
export function deletePhotoFiles(paths: readonly string[]): void {
  for (const path of paths) {
    try {
      const file = new File(resolvePhotoUri(path));
      if (file.exists) file.delete();
    } catch {
      // Ignored on purpose: the database row is already gone.
    }
  }
}
