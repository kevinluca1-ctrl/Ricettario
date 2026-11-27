import { isAbsoluteUri, photoResize } from '../photoSize';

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
