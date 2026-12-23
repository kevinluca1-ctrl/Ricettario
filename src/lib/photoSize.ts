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

export type PixelRect = { originX: number; originY: number; width: number; height: number };

/**
 * Where the photos of a row stand in one wide image. Null when equal parts would not look like
 * photos (much wider than high, or the reverse): the image is then kept whole. A hair is cut
 * at each side, where such images have a dividing line.
 */
export function photoRowRects(width: number, height: number, photos: number): PixelRect[] | null {
  const part = width / photos;
  const aspect = part / height;
  if (photos < 2 || !(aspect >= 0.6 && aspect <= 2)) return null;
  const edge = Math.ceil(part * 0.01);
  return Array.from({ length: photos }, (_, index) => ({
    originX: Math.round(index * part) + edge,
    originY: 0,
    width: Math.floor(part) - 2 * edge,
    height,
  }));
}

/** From this shape on (width / height) a photo needs more room than a normal one. */
export const WIDE_ASPECT = 2;

export function isWide(size: { width?: number | null; height?: number | null }): boolean {
  return !!size.width && !!size.height && size.width / size.height > WIDE_ASPECT;
}

/**
 * Width of a photo in a row of the given height. Nothing is cut off a wide photo: the row
 * scrolls. Very tall photos get a little more room than their shape needs.
 */
export function rowWidth(
  size: { width?: number | null; height?: number | null },
  height: number,
): number {
  const aspect = size.width && size.height ? size.width / size.height : 4 / 3;
  return Math.round(Math.min(Math.max(aspect, 0.75), 6) * height);
}

/**
 * Photos are stored with a path relative to the document directory
 * ("photos/abc.jpg"), so they survive app updates and backup restores that move
 * the directory. Older or external values with a scheme are used as they are.
 */
export function isAbsoluteUri(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value);
}
