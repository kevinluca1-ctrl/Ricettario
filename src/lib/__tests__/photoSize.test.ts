import { isAbsoluteUri, isWide, photoResize, photoRowRects, rowWidth } from '../photoSize';

describe('photoResize', () => {
  it('keeps small photos as they are', () => {
    expect(photoResize(1600, 1200)).toBeNull();
    expect(photoResize(800, 600)).toBeNull();
    expect(photoResize(0, 0)).toBeNull();
  });

  it('shrinks the longest edge to the maximum', () => {
    expect(photoResize(4000, 3000)).toEqual({ width: 1600 });
    expect(photoResize(3000, 4000)).toEqual({ height: 1600 });
    expect(photoResize(2000, 2000, 1000)).toEqual({ width: 1000 });
  });
});

describe('isAbsoluteUri', () => {
  it('tells stored relative paths from full URIs', () => {
    expect(isAbsoluteUri('photos/a.jpg')).toBe(false);
    expect(isAbsoluteUri('file:///data/a.jpg')).toBe(true);
    expect(isAbsoluteUri('content://media/1')).toBe(true);
  });
});

describe('photos in one wide image', () => {
  it('cuts a strip of three into three photos, without the dividing lines', () => {
    expect(photoRowRects(660, 170, 3)).toEqual([
      { originX: 3, originY: 0, width: 214, height: 170 },
      { originX: 223, originY: 0, width: 214, height: 170 },
      { originX: 443, originY: 0, width: 214, height: 170 },
    ]);
  });

  it('keeps an image whole when its parts would not look like photos', () => {
    expect(photoRowRects(660, 170, 1)).toBeNull();
    expect(photoRowRects(600, 600, 3)).toBeNull();
    expect(photoRowRects(3000, 200, 3)).toBeNull();
    expect(photoRowRects(0, 0, 3)).toBeNull();
  });

  it('gives a wide photo its whole width in a row', () => {
    expect(isWide({ width: 660, height: 170 })).toBe(true);
    expect(isWide({ width: 1600, height: 900 })).toBe(false);
    expect(isWide({ width: null, height: null })).toBe(false);
    expect(rowWidth({ width: 660, height: 170 }, 170)).toBe(660);
    expect(rowWidth({ width: 300, height: 900 }, 200)).toBe(150);
    expect(rowWidth({}, 300)).toBe(400);
  });
});
