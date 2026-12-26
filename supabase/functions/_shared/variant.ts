// GENERATED from src/features/import/ai/variant.ts by scripts/sync-functions.mjs. Do not edit here.
// "Diet variant" (docs/PLAN.md 6.8): the AI proposes which ingredient lines to replace or
// remove so a recipe fits a diet. It never says whether the result fits: the app recomputes
// nutrition and diet compliance itself (features/diets/dietVariant.ts). Shared with the
// Edge Function (zod and relative imports only).
import { z } from 'zod';

import type { CallModel } from './extract.ts';
import { askStructured } from './structured.ts';

export const VARIANT_PROMPT_VERSION = 'variant-2';
const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export const variantRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  servings: z.number().positive().max(200),
  ingredients: z
    .array(z.object({ index: z.number().int().min(0), text: z.string().max(200) }))
    .min(1)
    .max(80),
  diet: z.object({
    name: z.string().trim().min(1).max(80),
    /** Food groups the diet excludes, e.g. "meat", "dairy", "gluten". */
    excludedFlags: z.array(z.string().max(40)).max(20).default([]),
    /** Limits per portion, e.g. {"carbsG": {"max": 20}}. */
    thresholds: z
      .record(
        z.string().max(40),
        z.object({ max: z.number().optional(), min: z.number().optional() }),
      )
      .default({}),
  }),
  /** What the app found wrong with an earlier proposal; empty on the first try. */
  feedback: z.string().max(1200).default(''),
  /** Language of what goes into the recipe: the recipe's own. */
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
  /** Language of the reasons, which only the reader sees; the recipe's own when left out. */
  reasonLanguage: z.enum(['de', 'en', 'it']).optional(),
  /** Ingredient names the app knows, for the model to pick from. */
  catalog: z.array(z.string().max(80)).max(400).default([]),
});
export type VariantRequest = z.output<typeof variantRequestSchema>;

const substitutionSchema = z.object({
  index: z.number().int().min(0),
  action: z.enum(['replace', 'remove']),
  /** The new ingredient's name (replace only). */
  name: z.string().trim().min(1).max(80).nullish(),
  quantity: z.number().positive().max(100000).nullish(),
  unit: z.string().trim().max(20).nullish(),
  preparation: z.string().trim().max(120).nullish(),
  reason: z.string().trim().max(300).default(''),
});

export const variantProposalSchema = z.object({
  substitutions: z.array(substitutionSchema).max(40),
  summary: z.string().trim().max(400).default(''),
});
export type VariantProposal = z.output<typeof variantProposalSchema>;
export type Substitution = z.output<typeof substitutionSchema>;

export function variantSystemPrompt(request: VariantRequest): string {
  const limits = Object.entries(request.diet.thresholds)
    .map(([metric, limit]) => {
      const parts = [
        limit.max !== undefined ? `at most ${limit.max}` : null,
        limit.min !== undefined ? `at least ${limit.min}` : null,
      ].filter(Boolean);
      return `${metric}: ${parts.join(', ')}`;
    })
    .join('; ');
  return `You adapt a recipe to a diet by replacing or removing ingredient lines. Write every "name", "preparation" and the "summary" in ${LANGUAGE_NAMES[request.uiLanguage]}, every "reason" in ${LANGUAGE_NAMES[request.reasonLanguage ?? request.uiLanguage]}. Reply with one JSON object only:
{"substitutions":[{"index": integer, "action": "replace"|"remove", "name": string, "quantity": number, "unit": string|null, "preparation": string|null, "reason": string}], "summary": string}

Diet: ${request.diet.name}.
${request.diet.excludedFlags.length ? `Excluded food groups: ${request.diet.excludedFlags.join(', ')}.\n` : ''}${limits ? `Limits per portion: ${limits}.\n` : ''}
Rules:
- "index" is the ingredient line's index. Change only lines that break the diet or need to change to meet the limits; leave the rest out.
- For "replace" give the new ingredient's plain name, preferring one of the names in "catalog", and a sensible quantity with a unit (g, ml, tsp, tbsp, piece, ...). Keep the dish recognisable: same role in the dish.
- Do not claim the result fits the diet and do not give nutrition numbers: the app calculates them.
- One short reason per change.${request.feedback ? `\n\nYour earlier proposal did not pass the app's check:\n${request.feedback}\nPropose a corrected full list.` : ''}`;
}

export type VariantResult =
  | { ok: true; proposal: VariantProposal; promptVersion: string; model: string }
  | { ok: false; reason: 'invalid' | 'model_error' };

export async function proposeVariant(
  request: VariantRequest,
  callModel: CallModel,
): Promise<VariantResult> {
  const known = new Set(request.ingredients.map((line) => line.index));
  const result = await askStructured({
    system: variantSystemPrompt(request),
    user: JSON.stringify({
      title: request.title,
      servings: request.servings,
      ingredients: request.ingredients,
      catalog: request.catalog,
    }),
    schema: variantProposalSchema,
    check: (data) => {
      for (const sub of data.substitutions) {
        if (!known.has(sub.index)) return `Line index ${sub.index} does not exist.`;
        if (sub.action === 'replace' && (!sub.name || !sub.quantity)) {
          return `Line ${sub.index}: a replacement needs "name" and "quantity".`;
        }
      }
      return null;
    },
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'model_error' ? 'model_error' : 'invalid' };
  }
  return {
    ok: true,
    proposal: result.data,
    promptVersion: VARIANT_PROMPT_VERSION,
    model: result.model,
  };
}
