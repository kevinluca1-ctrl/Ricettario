import { revealBy } from '../reveal';

const visible = { top: 100, bottom: 500 };

it('scrolls down, up or not at all until something is in view', () => {
  expect(revealBy({ top: 200, bottom: 260 }, visible)).toBe(0);
  expect(revealBy({ top: 480, bottom: 540 }, visible)).toBe(40);
  expect(revealBy({ top: 60, bottom: 120 }, visible)).toBe(-40);
});
