// GENERATED from src/features/import/ai/optimize.ts by scripts/sync-functions.mjs. Do not edit here.
// "Optimize method" (docs/PLAN.md 6.4): the AI suggests a better order, temperatures and
// times with a short reason per step. Nothing is applied automatically: the app checks the
// answer against the food-safety table (../../optimize/foodSafety), the user accepts each
// step, and the original recipe is never changed (the result becomes a linked variant).
// Shared with the Edge Function (zod and relative imports only).
import { z } from 'zod';

import {
  validateOptimized,
  type MethodStep,
  type SafetyViolation,
} from './foodSafety.ts';
import type { CallModel } from './extract.ts';
import { askStructured } from './structured.ts';

export const OPTIMIZE_PROMPT_VERSION = 'optimize-1';
const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export const optimizeRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  ingredients: z.array(z.string().max(160)).max(80),
  steps: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(1500),
        temperatureC: z.number().min(0).max(350).nullable().default(null),
        durationMin: z.number().min(0).max(1440).nullable().default(null),
      }),
    )
    .min(1)
    .max(40),
  /** Language of what goes into the recipe: the recipe's own. */
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
  /** Language of the reasons, which only the reader sees; the recipe's own when left out. */
  reasonLanguage: z.enum(['de', 'en', 'it']).optional(),
});
export type OptimizeRequest = z.output<typeof optimizeRequestSchema>;

const optimizedStepSchema = z.object({
  /** Index of the original step this one comes from (0-based), null for a new step. */
  from: z.number().int().min(0).nullable(),
  text: z.string().trim().min(1).max(1500),
  temperatureC: z.number().min(0).max(350).nullable().default(null),
  durationMin: z.number().min(0).max(1440).nullable().default(null),
  /** Short reason, e.g. "Resting lets the juices redistribute." Empty when nothing changed. */
  reason: z.string().trim().max(300).default(''),
});

export const optimizedMethodSchema = z.object({
  steps: z.array(optimizedStepSchema).min(1).max(50),
  summary: z.string().trim().max(400).default(''),
});
export type OptimizedMethod = z.output<typeof optimizedMethodSchema>;

export function optimizeSystemPrompt(
  language: keyof typeof LANGUAGE_NAMES,
  reasonLanguage: keyof typeof LANGUAGE_NAMES = language,
): string {
  return `You are a careful cooking-method editor. You get a recipe's ingredients and numbered steps. Suggest a better method: a sensible order (prepare things that wait while others cook), clearer temperatures and times, and a short reason for each change. Write every step's "text" in ${LANGUAGE_NAMES[language]}, every "reason" and the "summary" in ${LANGUAGE_NAMES[reasonLanguage]}. Reply with one JSON object only:
{"steps":[{"from": integer|null, "text": string, "temperatureC": number|null, "durationMin": number|null, "reason": string}], "summary": string}

Rules:
- "from" is the 0-based index of the original step the new step comes from. Every original step must appear at least once. Steps may be reordered, split or merged (use the first index for a merged step).
- Never remove or weaken food safety. Never lower the core temperature, shorten the cooking of poultry, minced meat, pork, fish or egg dishes, or advise serving them rare. When you mention a core temperature for poultry, minced meat or reheated food it must be at least 74 C, for pork, beef, lamb and fish at least 63 C.
- Keep ingredient amounts out of it: do not change quantities. Keep the cook's intent. If a step is already good, copy it with an empty reason.
- Give reasons from cooking science in one short sentence (e.g. resting, browning, gluten, emulsions). Do not invent facts.
- These are suggestions the user will accept or reject step by step.`;
}

/** A readable list of what the table objects to, told to the model for its retry. */
export function describeViolations(violations: readonly SafetyViolation[]): string {
  return violations
    .map((violation) => {
      if (violation.kind === 'coreTemperature') {
        return `Step ${violation.stepIndex + 1}: core temperature ${violation.stated} C is below the safe minimum ${violation.min} C for ${violation.rule}.`;
      }
      if (violation.kind === 'undercooked') {
        return `Step ${violation.stepIndex + 1}: "${violation.word}" is not safe for ${violation.rule}.`;
      }
      return `Step ${violation.stepIndex + 1}: less heating than the original for ${violation.rule}.`;
    })
    .join('\n');
}

function checkOptimized(request: OptimizeRequest, method: OptimizedMethod): string | null {
  const used = new Set<number>();
  for (const step of method.steps) {
    if (step.from !== null) {
      if (step.from >= request.steps.length) return `"from" ${step.from} does not exist.`;
      used.add(step.from);
    }
  }
  const missing = request.steps.map((_, index) => index).filter((index) => !used.has(index));
  if (missing.length > 0) {
    return `Original steps ${missing.map((index) => index + 1).join(', ')} are missing; every original step must appear.`;
  }
  const violations = validateOptimized({
    ingredientNames: request.ingredients,
    original: request.steps as MethodStep[],
    optimized: method.steps,
  });
  return violations.length > 0 ? describeViolations(violations) : null;
}

export type OptimizeResult =
  | { ok: true; method: OptimizedMethod; promptVersion: string; model: string }
  | { ok: false; reason: 'invalid' | 'model_error' };

export async function optimizeMethod(
  request: OptimizeRequest,
  callModel: CallModel,
): Promise<OptimizeResult> {
  const user = JSON.stringify({
    title: request.title,
    ingredients: request.ingredients,
    steps: request.steps.map((step, index) => ({ index, ...step })),
  });
  const result = await askStructured({
    system: optimizeSystemPrompt(request.uiLanguage, request.reasonLanguage),
    user,
    schema: optimizedMethodSchema,
    check: (data) => checkOptimized(request, data),
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'model_error' ? 'model_error' : 'invalid' };
  }
  return {
    ok: true,
    method: result.data,
    promptVersion: OPTIMIZE_PROMPT_VERSION,
    model: result.model,
  };
}
