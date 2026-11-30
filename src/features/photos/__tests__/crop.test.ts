import {
  centredCrop,
  clampTransform,
  COVER_ASPECT,
  cropFromTransform,
  cropLayout,
  fitCrop,
  isValidCrop,
  transformFromCrop,
} from '../crop';

const landscape = { width: 1600, height: 1200 }; // 4:3
const portrait = { width: 1200, height: 1600 }; // 3:4
const wide = { width: 1600, height: 900 }; // 16:9
const frame = { width: 400, height: 300 }; // 4:3 editor frame

const close = (a: object, b: object) => {
  for (const [key, value] of Object.entries(b)) {
    expect((a as Record<string, number>)[key]).toBeCloseTo(value as number, 5);
  }
};

describe('centredCrop', () => {
  it('keeps a 4:3 photo whole', () => {
    close(centredCrop(landscape, COVER_ASPECT), { x: 0, y: 0, w: 1, h: 1 });
  });
  it('cuts the sides of a wide photo', () => {
    close(centredCrop(wide, COVER_ASPECT), { x: 0.125, y: 0, w: 0.75, h: 1 });
  });
  it('cuts top and bottom of a portrait photo', () => {
    const crop = centredCrop(portrait, COVER_ASPECT);
    close(crop, { x: 0, w: 1, h: 0.5625 });
    expect(crop.y).toBeCloseTo((1 - 0.5625) / 2, 5);
  });
});

describe('editor transform', () => {
  it('shows the centred crop at zoom 1 without shift', () => {
    close(
      cropFromTransform({ scale: 1, tx: 0, ty: 0 }, wide, frame),
      centredCrop(wide, COVER_ASPECT),
    );
  });

  it('zooms in around the centre', () => {
    close(cropFromTransform({ scale: 2, tx: 0, ty: 0 }, landscape, frame), {
      x: 0.25,
      y: 0.25,
      w: 0.5,
      h: 0.5,
    });
  });

  it('moving the image right shows more of its left side', () => {
    const crop = cropFromTransform({ scale: 2, tx: 100, ty: 0 }, landscape, frame);
    expect(crop.x).toBeLessThan(0.25);
    expect(crop.w).toBeCloseTo(0.5, 5);
  });

  it('never leaves empty edges and limits zoom', () => {
    expect(clampTransform({ scale: 0.5, tx: 0, ty: 0 }, landscape, frame).scale).toBe(1);
    expect(clampTransform({ scale: 99, tx: 0, ty: 0 }, landscape, frame).scale).toBe(5);
    // At zoom 1 a 4:3 photo fills the frame exactly: no room to move.
    expect(clampTransform({ scale: 1, tx: 80, ty: -50 }, landscape, frame)).toEqual({
      scale: 1,
      tx: 0,
      ty: 0,
    });
    const crop = cropFromTransform({ scale: 1, tx: 9999, ty: 0 }, wide, frame);
    expect(crop.x).toBeCloseTo(0, 5);
    expect(isValidCrop(crop)).toBe(true);
  });

  it('round-trips crop -> transform -> crop', () => {
    for (const image of [landscape, portrait, wide]) {
      for (const t of [
        { scale: 1, tx: 0, ty: 0 },
        { scale: 1.7, tx: 40, ty: -25 },
        { scale: 3, tx: -120, ty: 60 },
      ]) {
        const crop = cropFromTransform(t, image, frame);
        close(cropFromTransform(transformFromCrop(crop, image, frame), image, frame), crop);
      }
    }
  });
});

describe('fitCrop and cropLayout', () => {
  it('takes the centre square of a 4:3 crop for a square thumbnail', () => {
    const square = fitCrop({ x: 0, y: 0, w: 1, h: 1 }, landscape, 1);
    close(square, { x: 0.125, y: 0, w: 0.75, h: 1 });
    expect(isValidCrop(square)).toBe(true);
  });

  it('positions the full image so only the crop is visible', () => {
    expect(cropLayout({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, { width: 200, height: 150 })).toEqual({
      width: 400,
      height: 300,
      left: -100,
      top: -75,
    });
  });

  it('validates stored crops', () => {
    expect(isValidCrop({ x: 0, y: 0, w: 1, h: 1 })).toBe(true);
    expect(isValidCrop({ x: 0.5, y: 0, w: 0.6, h: 1 })).toBe(false);
    expect(isValidCrop({ x: 0, y: 0, w: 0, h: 1 })).toBe(false);
    expect(isValidCrop(null)).toBe(false);
  });
});
