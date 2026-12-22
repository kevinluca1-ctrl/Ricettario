// Checks a draft against the user's diet profile with our own ingredient data, never with what
// an AI says about its recipe (ADR-0015). Pure.
import type { Allergen, DietFlag } from '@/db/schema/types';

export type ProfileFood = {
  id: string;
  dietFlags: DietFlag[];
  allergens: Allergen[];
  /** False for an ingredient of the user's own: nobody has said what is in it. */
  isSeeded: boolean;
};

export type ProfileCheck = {
  /** Lines that break the profile, as written in the recipe. */
  conflicts: string[];
  /** Lines without an ingredient the app knows the facts of: it cannot say anything about them. */
  unchecked: string[];
};

export function checkProfile(
  lines: readonly { ingredientId: string | null; rawText: string }[],
  foods: ReadonlyMap<string, ProfileFood>,
  profile: { excludedFlags: readonly DietFlag[]; avoid: readonly Allergen[] },
): ProfileCheck {
  const check: ProfileCheck = { conflicts: [], unchecked: [] };
  if (profile.excludedFlags.length === 0 && profile.avoid.length === 0) return check;
  for (const line of lines) {
    const food = line.ingredientId ? foods.get(line.ingredientId) : undefined;
    if (!food?.isSeeded) check.unchecked.push(line.rawText);
    else if (
      food.dietFlags.some((flag) => profile.excludedFlags.includes(flag)) ||
      food.allergens.some((allergen) => profile.avoid.includes(allergen))
    ) {
      check.conflicts.push(line.rawText);
    }
  }
  return check;
}
