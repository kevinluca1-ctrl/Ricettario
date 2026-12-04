/** Longest edge of stored photos. Enough for a phone screen and a printed page. */
export const PHOTO_MAX_EDGE = 1600;
export const PHOTO_JPEG_QUALITY = 0.8;
/** Photos live here, relative to the app's document directory. */
export const PHOTO_DIR = 'photos';
/**
 * Longest edge of list thumbnails. List tiles are 72 dp wide and may show a zoomed
 * crop of the photo, so 512 px keeps them sharp on 3x screens.
 */
export const THUMB_MAX_EDGE = 512;
const THUMB_DIR = `${PHOTO_DIR}/thumbs`;

/** Where the thumbnail of a stored photo lives: same file name in the thumbs folder. */
export function thumbPathFor(stored: string): string {
  const name = stored.split(/[\\/]/).pop() ?? stored;
  return `${THUMB_DIR}/${name}`;
}

/** Resize that keeps the aspect ratio and only ever shrinks. Null means keep the size. */
export function photoResize(
  width: number,
  height: number,
  maxEdge = PHOTO_MAX_EDGE,
): { width: number } | { height: number } | null {
  if (width <= 0 || height <= 0 || Math.max(width, height) <= maxEdge) return null;
  return width >= height ? { width: maxEdge } : { height: maxEdge };
}

/**
 * Photos are stored with a path relative to the document directory
 * ("photos/abc.jpg"), so they survive app updates and backup restores that move
 * the directory. Older or external values with a scheme are used as they are.
 */
export function isAbsoluteUri(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value);
}
