// Turns the user's per-step choices on an optimized method into the steps of a new variant.
import type { OptimizedMethod } from '@/features/import/ai/optimize';

export type OriginalStep = {
  id: string;
  text: string;
  temperatureC: number | null;
  durationSec: number | null;
  timer: boolean;
};

export type NewStep = {
  /** Index of the original step whose saved row and photos this step keeps (first use only). */
  keeps: number | null;
  text: string;
  temperatureC: number | null;
  durationSec: number | null;
  timer: boolean;
};

/**
 * `accepted[i]` says whether optimized step i is taken. A refused step falls back to the
 * original it came from (so nothing is lost), or is left out when it is a new step. A saved
 * step (and its photos) stays with the first step that came from it.
 */
export function buildSteps(
  originals: readonly OriginalStep[],
  method: OptimizedMethod,
  accepted: readonly boolean[],
): NewStep[] {
  const used = new Set<number>();
  const steps: NewStep[] = [];
  method.steps.forEach((step, index) => {
    const original = step.from === null ? undefined : originals[step.from];
    const take = accepted[index] === true;
    if (!take && !original) return;
    const keeps = step.from !== null && original && !used.has(step.from) ? step.from : null;
    if (keeps !== null) used.add(keeps);
    if (take) {
      const durationSec = step.durationMin === null ? null : Math.round(step.durationMin * 60);
      steps.push({
        keeps,
        text: step.text,
        temperatureC: step.temperatureC,
        durationSec,
        timer: durationSec !== null && durationSec > 0 ? (original?.timer ?? true) : false,
      });
    } else if (original) {
      steps.push({
        keeps,
        text: original.text,
        temperatureC: original.temperatureC,
        durationSec: original.durationSec,
        timer: original.timer,
      });
    }
  });
  return steps;
}

/** Whether a suggested step differs from the original it came from (nothing to review if not). */
export function isChange(
  step: OptimizedMethod['steps'][number],
  original: OriginalStep | undefined,
): boolean {
  if (!original) return true;
  const sameDuration =
    (step.durationMin === null ? null : Math.round(step.durationMin * 60)) === original.durationSec;
  return (
    step.text.trim() !== original.text.trim() ||
    step.temperatureC !== original.temperatureC ||
    !sameDuration
  );
}
