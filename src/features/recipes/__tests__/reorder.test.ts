import { edgeScrollSpeed, moveItem, shiftFor, targetIndex } from '../reorder';

describe('moveItem', () => {
  const list = ['a', 'b', 'c', 'd'];

  it('moves an item down and up', () => {
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(list, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('leaves the list unchanged for the same index', () => {
    expect(moveItem(list, 2, 2)).toEqual(list);
  });

  it('clamps the target and ignores an invalid source', () => {
    expect(moveItem(list, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveItem(list, 2, -5)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveItem(list, 7, 0)).toEqual(list);
  });

  it('does not change the input', () => {
    const input = ['x', 'y'];
    moveItem(input, 0, 1);
    expect(input).toEqual(['x', 'y']);
  });
});

describe('targetIndex', () => {
  const even = [50, 50, 50, 50];

  it('stays put for small moves', () => {
    expect(targetIndex(even, 1, 0, 4)).toBe(1);
    expect(targetIndex(even, 1, 20, 4)).toBe(1);
    expect(targetIndex(even, 1, -20, 4)).toBe(1);
  });

  it('passes a row once the centre crosses its middle', () => {
    // Row 1 centre 79, row 2 middle 133: needs more than 54 points.
    expect(targetIndex(even, 1, 53, 4)).toBe(1);
    expect(targetIndex(even, 1, 55, 4)).toBe(2);
    expect(targetIndex(even, 1, -55, 4)).toBe(0);
  });

  it('stops at the ends', () => {
    expect(targetIndex(even, 0, 1000, 4)).toBe(3);
    expect(targetIndex(even, 3, -1000, 4)).toBe(0);
  });

  it('uses each row height', () => {
    // A tall step below: its middle is far down.
    const heights = [40, 40, 200];
    expect(targetIndex(heights, 1, 80, 0)).toBe(1);
    expect(targetIndex(heights, 1, 121, 0)).toBe(2);
  });

  it('returns the source for an invalid index', () => {
    expect(targetIndex(even, 9, 100, 4)).toBe(9);
  });
});

describe('shiftFor', () => {
  it('moves rows between source and target up when dragging down', () => {
    expect([0, 1, 2, 3, 4].map((i) => shiftFor(i, 1, 3, 54))).toEqual([0, 0, -54, -54, 0]);
  });

  it('moves rows between target and source down when dragging up', () => {
    expect([0, 1, 2, 3, 4].map((i) => shiftFor(i, 3, 1, 54))).toEqual([0, 54, 54, 0, 0]);
  });

  it('moves nothing when the row has not left its place', () => {
    expect([0, 1, 2].map((i) => shiftFor(i, 1, 1, 54))).toEqual([0, 0, 0]);
  });
});

describe('edgeScrollSpeed', () => {
  it('is zero away from the edges', () => {
    expect(edgeScrollSpeed(300, 600, 80, 12)).toBe(0);
  });

  it('scrolls up near the top and down near the bottom, faster at the edge', () => {
    expect(edgeScrollSpeed(40, 600, 80, 12)).toBe(-6);
    expect(edgeScrollSpeed(0, 600, 80, 12)).toBe(-12);
    expect(edgeScrollSpeed(560, 600, 80, 12)).toBe(6);
    expect(edgeScrollSpeed(700, 600, 80, 12)).toBe(12);
  });

  it('is zero without a measured viewport', () => {
    expect(edgeScrollSpeed(10, 0, 80, 12)).toBe(0);
  });
});
