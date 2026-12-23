import { stackSegments } from '../segments';

const kinds = [{ label: 'Neues Rezept' }, { label: 'Variante' }, { label: 'Übersetzung' }];
const units = [{ label: 'Metrisch (g, ml)' }, { label: 'Imperial (oz, cups)' }];

// Seen in the last check before 1.0: at the largest text size the labels ended in dots.
it('stays in one row as long as every word fits', () => {
  expect(stackSegments(kinds, 348, 1)).toBe(false);
  expect(stackSegments(units, 296, 1.3)).toBe(false);
});

it('goes below each other when a word would be cut', () => {
  expect(stackSegments(kinds, 296, 1.3)).toBe(true);
  expect(stackSegments(units, 250, 2)).toBe(true);
  expect(stackSegments([{ label: 'Kühlschrank', icon: 'fridge' }, { label: 'x' }], 180, 1)).toBe(
    true,
  );
});

it('waits for the width before it decides', () => {
  expect(stackSegments(kinds, 0, 2)).toBe(false);
});
