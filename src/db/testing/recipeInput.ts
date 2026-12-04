import type { RecipeInput } from '@/features/recipes/schema';

/** Recipe input without saved step ids, to compare a copy with its source. */
export function withoutStepIds(input: RecipeInput | null | undefined) {
  if (!input) return input;
  return { ...input, steps: input.steps.map(({ id: _id, ...step }) => step) };
}
