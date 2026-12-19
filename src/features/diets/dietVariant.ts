// Diet variant, the deterministic half (docs/PLAN.md 6.9). The AI proposes substitutions;
// everything that decides the outcome is calculated here: the new ingredient lines, the
// nutrition before and after, and whether the diet's rule is met. If the first proposal
// does not meet the rule, the AI gets one retry with the reasons. A result that still does
// not pass is shown with its reasons, never as a success.
import type { RecipeInput } from '@/features/recipes/schema';
import { isUnitCode } from '@/features/recipes/units';
import type { Nutrients } from '@/db/schema/types';
import type { Substitution } from '@/features/import/ai/variant';
import { computeNutrition } from '@/features/nutrition/computeNutrition';

import {
  classifyDiet,
  dietMetrics,
  type DietInput,
  type DietReason,
  type DietResult,
  type DietRule,
} from './classifyDiets';

export type Line = RecipeInput['ingredients'][number];
/** Finds a library ingredient for a name; null when there is none (the line stays unlinked). */
export type ResolveIngredient = (name: string) => string | null;

function lineText(quantity: number | null, unit: string | null, name: string): string {
  const amount = quantity === null ? '' : `${Math.round(quantity * 100) / 100}`;
  return [amount, unit ?? '', name].filter(Boolean).join(' ');
}

/** The ingredient lines after the substitutions; a refused or unknown index changes nothing. */
export function applySubstitutions(
  lines: readonly Line[],
  substitutions: readonly Substitution[],
  resolve: ResolveIngredient,
): Line[] {
  const byIndex = new Map(substitutions.map((sub) => [sub.index, sub]));
  const result: Line[] = [];
  lines.forEach((line, index) => {
    const sub = byIndex.get(index);
    if (!sub) {
      result.push(line);
      return;
    }
    if (sub.action === 'remove' || !sub.name || !sub.quantity) return;
    const unit = sub.unit && isUnitCode(sub.unit) ? sub.unit : null;
    result.push({
      ...line,
      ingredientId: resolve(sub.name),
      rawText: lineText(sub.quantity, sub.unit ?? null, sub.name),
      quantity: sub.quantity,
      unit,
      preparation: sub.preparation ?? null,
      // The old alternatives belonged to the old ingredient.
      alternatives: [],
      includeInNutrition: line.includeInNutrition,
    });
  });
  return result;
}

export type Evaluation = {
  result: DietResult;
  nutrition: Nutrients;
  completeness: number;
};

export function evaluate(
  rule: DietRule,
  inputs: readonly DietInput[],
  servings: number,
): Evaluation {
  const metrics = dietMetrics(inputs, servings);
  return {
    result: classifyDiet(rule, inputs, metrics),
    nutrition: computeNutrition(inputs, servings).perPortion,
    completeness: metrics.completeness,
  };
}

/** The reasons a result is not compliant, as text for the AI's retry. */
export function describeReasons(reasons: readonly DietReason[]): string {
  return reasons
    .map((reason) => {
      if (reason.kind === 'contains')
        return `"${reason.ingredient}" still contains ${reason.flag}.`;
      if (reason.kind === 'metric') {
        return `${reason.metric} is ${Math.round(reason.value * 10) / 10} per portion, ${reason.bound === 'max' ? 'over the limit of' : 'under the minimum of'} ${reason.limit}.`;
      }
      if (reason.kind === 'unknownIngredients') {
        return `Ingredients with no diet data: ${reason.ingredients.join(', ')}.`;
      }
      return 'Not enough nutrition data to judge.';
    })
    .join('\n');
}

export type DietVariantOutcome = {
  lines: Line[];
  proposal: { substitutions: Substitution[]; summary: string };
  before: Evaluation;
  after: Evaluation;
  /** 1 or 2 (2 after the retry). */
  attempts: number;
};

export type Propose = (
  feedback: string,
) => Promise<{ substitutions: Substitution[]; summary: string } | null>;

/**
 * Runs the proposal, rechecks it, and retries once with the reasons when the rule is not
 * met. Null when the AI could not give a proposal at all.
 */
export async function buildDietVariant(input: {
  lines: readonly Line[];
  servings: number;
  rule: DietRule;
  propose: Propose;
  resolve: ResolveIngredient;
  inputsOf: (lines: readonly Line[]) => DietInput[];
}): Promise<DietVariantOutcome | null> {
  const before = evaluate(input.rule, input.inputsOf(input.lines), input.servings);
  let feedback = '';
  let best: DietVariantOutcome | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const proposal = await input.propose(feedback);
    if (!proposal) return best;
    const lines = applySubstitutions(input.lines, proposal.substitutions, input.resolve);
    const after = evaluate(input.rule, input.inputsOf(lines), input.servings);
    best = { lines, proposal, before, after, attempts: attempt };
    if (after.result.status !== 'not_compliant') return best;
    feedback = describeReasons(after.result.reasons);
  }
  return best;
}
