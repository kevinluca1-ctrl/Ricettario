// Non-destructive photo crop: a rectangle in normalised image coordinates
// (0..1 of width and height). The photo file itself is never changed.

export type Crop = { x: number; y: number; w: number; h: number };
export type Size = { width: number; height: number };

/** Shape of the cover photo on the recipe card. */
export const COVER_ASPECT = 4 / 3;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The largest centred crop with the given aspect (width / height in pixels). */
export function centredCrop(image: Size, aspect: number): Crop {
  const imageAspect = image.width / image.height;
  if (imageAspect > aspect) {
    const w = aspect / imageAspect;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = imageAspect / aspect;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

/**
 * Shrinks a crop around its centre to another aspect, e.g. a 4:3 cover crop
 * shown in a square thumbnail. Never grows beyond the original crop.
 */
export function fitCrop(crop: Crop, image: Size, aspect: number): Crop {
  const pixelAspect = (crop.w * image.width) / (crop.h * image.height);
  const cx = crop.x + crop.w / 2;
  const cy = crop.y + crop.h / 2;
  if (pixelAspect > aspect) {
    const w = crop.w * (aspect / pixelAspect);
    return { x: cx - w / 2, y: crop.y, w, h: crop.h };
  }
  const h = crop.h * (pixelAspect / aspect);
  return { x: crop.x, y: cy - h / 2, w: crop.w, h };
}

/**
 * Editor state: the image is drawn at `baseScale * scale` (baseScale makes it
 * just cover the frame) and shifted by (tx, ty) frame pixels from centred.
 */
export type CropTransform = { scale: number; tx: number; ty: number };

export const MAX_ZOOM = 5;

export function baseScale(image: Size, frame: Size): number {
  return Math.max(frame.width / image.width, frame.height / image.height);
}

/** Keeps the image covering the whole frame: zoom at least 1, no empty edges. */
export function clampTransform(t: CropTransform, image: Size, frame: Size): CropTransform {
  const scale = clamp(t.scale, 1, MAX_ZOOM);
  const s = baseScale(image, frame) * scale;
  const maxX = Math.max(0, (image.width * s - frame.width) / 2);
  const maxY = Math.max(0, (image.height * s - frame.height) / 2);
  // "+ 0" turns -0 into 0 so results compare cleanly.
  return { scale, tx: clamp(t.tx, -maxX, maxX) + 0, ty: clamp(t.ty, -maxY, maxY) + 0 };
}

/** The part of the image visible in the frame for a given editor state. */
export function cropFromTransform(t: CropTransform, image: Size, frame: Size): Crop {
  const { scale, tx, ty } = clampTransform(t, image, frame);
  const s = baseScale(image, frame) * scale;
  const w = frame.width / (image.width * s);
  const h = frame.height / (image.height * s);
  const x = 0.5 - w / 2 - tx / (image.width * s);
  const y = 0.5 - h / 2 - ty / (image.height * s);
  return {
    x: clamp(x, 0, 1 - w),
    y: clamp(y, 0, 1 - h),
    w: Math.min(1, w),
    h: Math.min(1, h),
  };
}

/** Editor state that shows an existing crop (inverse of `cropFromTransform`). */
export function transformFromCrop(crop: Crop, image: Size, frame: Size): CropTransform {
  const s0 = baseScale(image, frame);
  const scale = frame.width / (image.width * s0 * crop.w);
  const s = s0 * scale;
  const tx = (0.5 - crop.w / 2 - crop.x) * image.width * s;
  const ty = (0.5 - crop.h / 2 - crop.y) * image.height * s;
  return clampTransform({ scale, tx, ty }, image, frame);
}

/**
 * Layout for drawing a cropped image inside a box: the full image is scaled and
 * shifted so that only the crop shows (the box clips the rest).
 */
export function cropLayout(
  crop: Crop,
  box: Size,
): { width: number; height: number; left: number; top: number } {
  const width = box.width / crop.w;
  const height = box.height / crop.h;
  return { width, height, left: -crop.x * width, top: -crop.y * height };
}

export function isValidCrop(crop: Partial<Crop> | null | undefined): crop is Crop {
  if (!crop) return false;
  const { x, y, w, h } = crop;
  return (
    [x, y, w, h].every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    (w as number) > 0 &&
    (h as number) > 0 &&
    (x as number) >= -1e-6 &&
    (y as number) >= -1e-6 &&
    (x as number) + (w as number) <= 1 + 1e-6 &&
    (y as number) + (h as number) <= 1 + 1e-6
  );
}
