import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { newId } from './id';
import {
  isAbsoluteUri,
  PHOTO_DIR,
  PHOTO_JPEG_QUALITY,
  photoResize,
  photoRowRects,
  THUMB_MAX_EDGE,
  thumbPathFor,
  type PixelRect,
} from './photoSize';

export type StoredPhoto = { path: string; thumbPath: string | null; width: number; height: number };

/** Full URI for a stored photo path, for <Image source>. */
export function resolvePhotoUri(stored: string): string {
  return isAbsoluteUri(stored) ? stored : new File(Paths.document, stored).uri;
}

/** True when the file of a stored photo path is on the phone. */
export function photoFileExists(stored: string): boolean {
  try {
    return new File(resolvePhotoUri(stored)).exists;
  } catch {
    return false;
  }
}

/**
 * Copies a picked or captured image into app storage: shrunk to the max edge,
 * re-encoded as JPEG. The original in the gallery is never touched.
 */
export async function importPhoto(
  sourceUri: string,
  size?: { width: number; height: number },
  part?: PixelRect,
): Promise<StoredPhoto> {
  const context = ImageManipulator.manipulate(sourceUri);
  if (part) context.crop(part);
  const known = part ?? size;
  const resize = known ? photoResize(known.width, known.height) : null;
  if (resize) context.resize(resize);
  let image = await context.renderAsync();
  // A photo from the web comes without its size: it is known only now.
  const late = known ? null : photoResize(image.width, image.height);
  if (late) image = await ImageManipulator.manipulate(image).resize(late).renderAsync();
  const saved = await image.saveAsync({ compress: PHOTO_JPEG_QUALITY, format: SaveFormat.JPEG });

  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });
  const name = `${newId()}.jpg`;
  await new File(saved.uri).move(new File(directory, name));
  const path = `${PHOTO_DIR}/${name}`;
  const thumbPath = await createThumbnail(path, { width: saved.width, height: saved.height }).catch(
    () => null,
  );
  return { path, thumbPath, width: saved.width, height: saved.height };
}

/** Like `importPhoto`, for an image that shows several photos side by side: one file each. */
export async function importPhotoRow(sourceUri: string, photos: number): Promise<StoredPhoto[]> {
  if (photos < 2) return [await importPhoto(sourceUri)];
  const whole = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const parts = photoRowRects(whole.width, whole.height, photos);
  if (!parts) return [await importPhoto(sourceUri, whole)];
  const stored: StoredPhoto[] = [];
  try {
    for (const part of parts) stored.push(await importPhoto(sourceUri, undefined, part));
  } catch (error) {
    deletePhotoFiles(stored.map((photo) => photo.path));
    throw error;
  }
  return stored;
}

/**
 * Stores a JPEG that arrives as base64 text (an AI drawing) like any imported photo: re-encoded
 * into the photo folder with a thumbnail. The temporary file is always removed.
 */
export async function importPhotoFromBase64(data: string): Promise<StoredPhoto> {
  const temp = new File(Paths.cache, `${newId()}.jpg`);
  try {
    temp.create({ intermediates: true, overwrite: true });
    await temp.write(data, { encoding: 'base64' });
    return await importPhoto(temp.uri);
  } finally {
    try {
      temp.delete();
    } catch {
      // Nothing left to clean up.
    }
  }
}

/**
 * Writes the small list copy of a stored photo next to it and returns its path.
 * Lists decode this instead of the full photo.
 */
export async function createThumbnail(
  stored: string,
  size: { width: number | null; height: number | null },
): Promise<string> {
  const context = ImageManipulator.manipulate(resolvePhotoUri(stored));
  const resize =
    size.width && size.height ? photoResize(size.width, size.height, THUMB_MAX_EDGE) : null;
  context.resize(resize ?? { width: THUMB_MAX_EDGE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: PHOTO_JPEG_QUALITY, format: SaveFormat.JPEG });
  const path = thumbPathFor(stored);
  const target = new File(Paths.document, path);
  target.parentDirectory.create({ idempotent: true, intermediates: true });
  if (target.exists) target.delete();
  await new File(saved.uri).move(target);
  return path;
}

/** Longest edge of a photo inside a shared document. */
const DOCUMENT_MAX_EDGE = 1000;

/** A stored photo as base64 JPEG, shrunk for a document. The stored file is not touched. */
export async function photoAsBase64(
  stored: string,
  size: { width: number | null; height: number | null },
): Promise<string> {
  const context = ImageManipulator.manipulate(resolvePhotoUri(stored));
  const resize =
    size.width && size.height ? photoResize(size.width, size.height, DOCUMENT_MAX_EDGE) : null;
  if (resize) context.resize(resize);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    base64: true,
    compress: PHOTO_JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });
  try {
    new File(saved.uri).delete();
  } catch {
    // Only a temporary copy: the system clears it.
  }
  if (!saved.base64) throw new Error('photo_not_readable');
  return saved.base64;
}

/** Duplicates a stored photo, e.g. for a recipe variant, so each recipe owns its files. */
export async function copyPhotoFile(stored: string): Promise<string> {
  const directory = new Directory(Paths.document, PHOTO_DIR);
  directory.create({ idempotent: true, intermediates: true });
  const name = `${newId()}.jpg`;
  await new File(resolvePhotoUri(stored)).copy(new File(directory, name));
  return `${PHOTO_DIR}/${name}`;
}

/** Deletes photos and their thumbnails. Best effort: a missing file is not an error. */
export function deletePhotoFiles(paths: readonly string[]): void {
  for (const path of paths.flatMap((p) => (isAbsoluteUri(p) ? [p] : [p, thumbPathFor(p)]))) {
    try {
      const file = new File(resolvePhotoUri(path));
      if (file.exists) file.delete();
    } catch {
      // Ignored on purpose: the database row is already gone.
    }
  }
}
