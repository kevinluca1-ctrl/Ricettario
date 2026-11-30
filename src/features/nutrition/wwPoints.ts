// Estimated WW points using the published SmartPoints formula (2015 to 2021).
// WW's current Points formula is not public; this is an estimate, clearly labelled
// in the UI, and does not know ZeroPoint foods or personal plan settings.
import type { Nutrients } from '@/db/schema/types';

export const SMARTPOINTS_FACTORS = {
  kcal: 0.0305,
  satFatG: 0.275,
  sugarG: 0.12,
  proteinG: -0.098,
} as const;

export function wwSmartPoints(
  n: Pick<Nutrients, 'kcal' | 'satFatG' | 'sugarG' | 'proteinG'>,
): number {
  const raw =
    n.kcal * SMARTPOINTS_FACTORS.kcal +
    n.satFatG * SMARTPOINTS_FACTORS.satFatG +
    n.sugarG * SMARTPOINTS_FACTORS.sugarG +
    n.proteinG * SMARTPOINTS_FACTORS.proteinG;
  return Math.max(0, Math.round(raw));
}
