/** @jest-environment node */
import { optimizedMethodSchema } from '@/features/import/ai/optimize';

import { buildSteps, isChange, type OriginalStep } from '../applyOptimization';

const originals: OriginalStep[] = [
  { id: 'a', text: 'Heat oven.', temperatureC: 200, durationSec: 900, timer: true },
  { id: 'b', text: 'Roast.', temperatureC: 200, durationSec: 3600, timer: true },
];
const method = optimizedMethodSchema.parse({
  steps: [
    { from: 1, text: 'Roast to 75 C core.', temperatureC: 200, durationMin: 55, reason: 'Core.' },
    { from: 0, text: 'Heat oven meanwhile.', temperatureC: 200, durationMin: 15 },
    { from: null, text: 'Rest 10 minutes.', durationMin: 10 },
  ],
});

describe('applying an optimization', () => {
  it('takes accepted steps in the new order and keeps the original ids', () => {
    const steps = buildSteps(originals, method, [true, true, true]);
    expect(steps.map((s) => s.keeps)).toEqual([1, 0, null]);
    expect(steps[0]).toMatchObject({ text: 'Roast to 75 C core.', durationSec: 3300, timer: true });
    expect(steps[2]).toMatchObject({ durationSec: 600, timer: true });
  });

  it('falls back to the original for a refused step and drops a refused new step', () => {
    const steps = buildSteps(originals, method, [false, true, false]);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({ keeps: 1, text: 'Roast.', durationSec: 3600 });
    expect(steps[1]).toMatchObject({ keeps: 0, text: 'Heat oven meanwhile.' });
  });

  it('keeps a saved step only once when a step is split', () => {
    const split = optimizedMethodSchema.parse({
      steps: [
        { from: 0, text: 'Heat oven.' },
        { from: 0, text: 'Line the tray.' },
        { from: 1, text: 'Roast.' },
      ],
    });
    expect(buildSteps(originals, split, [true, true, true]).map((s) => s.keeps)).toEqual([
      0,
      null,
      1,
    ]);
  });

  it('knows which suggestions are real changes', () => {
    const [first, second] = method.steps;
    expect(isChange(first!, originals[1])).toBe(true);
    expect(isChange({ ...second!, text: 'Heat oven.' }, originals[0])).toBe(false);
    expect(isChange(method.steps[2]!, undefined)).toBe(true);
  });
});
