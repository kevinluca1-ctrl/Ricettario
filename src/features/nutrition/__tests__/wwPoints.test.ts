import { wwSmartPoints } from '../wwPoints';

const n = (kcal: number, satFatG: number, sugarG: number, proteinG: number) => ({
  kcal,
  satFatG,
  sugarG,
  proteinG,
});

describe('wwSmartPoints', () => {
  it.each([
    // kcal, sat fat, sugar, protein -> points
    [n(0, 0, 0, 0), 0],
    [n(100, 0, 0, 0), 3], // 3.05
    [n(660, 10, 3, 28), 20], // a portion of carbonara: 20.13 + 2.75 + 0.36 - 2.744 = 20.496 -> 20
    [n(120, 0, 0, 25), 1], // lean protein: 3.66 - 2.45 = 1.2
    [n(52, 0, 10, 0.3), 3], // an apple: 1.59 + 1.2 - 0.03 = 2.8
    [n(400, 0, 100, 0), 24], // 100 g sugar: 12.2 + 12
  ])('%j -> %p', (nutrients, points) => {
    expect(wwSmartPoints(nutrients)).toBe(points);
  });

  it('never goes below zero', () => {
    expect(wwSmartPoints(n(20, 0, 0, 30))).toBe(0);
  });
});
