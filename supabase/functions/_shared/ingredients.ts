// GENERATED from src/features/import/ai/ingredients.ts by scripts/sync-functions.mjs. Do not edit here.
// "Suggest ingredients with AI" for a recipe that has few or none (docs/adr/0009 family of
// gap fillers). The model sees the title, the servings, the method the user already wrote and
// the ingredients already there. Every line is a suggestion the user ticks before it enters
// the form; amounts the method states are copied, others are typical amounts and are marked as
// an estimate. Nutrition and diets are computed later by the app from what the user keeps.
// Shared with the Edge Function (zod and relative imports only).
import { z } from 'zod';

import { UNIT_CODES } from './units.ts';
import type { CallModel } from './extract.ts';
import { askStructured } from './structured.ts';

export const INGREDIENTS_PROMPT_VERSION = 'ingredients-1';

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;
type Language = keyof typeof LANGUAGE_NAMES;

export const ingredientsRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  servings: z
    .number()
    .int()
    .min(1)
    .max(100)
    .nullish()
    .transform((value) => value ?? null),
  /** The steps the user wrote; amounts in them win over anything the model would guess. */
  steps: z.array(z.string().trim().min(1).max(600)).max(40).default([]),
  /** Names already in the recipe: never suggested again. */
  existing: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
});
export type IngredientsRequest = z.output<typeof ingredientsRequestSchema>;

const text = z.string().trim().min(1).max(200);
const optionalText = z
  .string()
  .trim()
  .max(120)
  .nullish()
  .transform((value) => (value ? value : null));

/** A unit the app does not know ("handful") moves to `unitText` instead of failing the answer. */
function keepKnownUnit(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const line = value as { unit?: unknown; unitText?: unknown };
  if (typeof line.unit !== 'string' || (UNIT_CODES as readonly string[]).includes(line.unit)) {
    return value;
  }
  return { ...value, unit: null, unitText: line.unitText ?? line.unit };
}

const suggestedIngredientObject = z.object({
  /** The line as it would be written, e.g. "200 g spaghetti". */
  rawText: text,
  /** Name only, e.g. "spaghetti". */
  name: z.string().trim().min(1).max(120),
  quantity: z
    .number()
    .positive()
    .nullish()
    .transform((value) => value ?? null),
  unit: z
    .enum(UNIT_CODES)
    .nullish()
    .transform((value) => value ?? null),
  unitText: optionalText,
  preparation: optionalText,
  optional: z.boolean().default(false),
  /** Where the amount comes from: the user's steps, a typical amount, or there is none. */
  amountBasis: z.enum(['steps', 'estimate', 'none']).default('estimate'),
});
export const suggestedIngredientSchema = z.preprocess(keepKnownUnit, suggestedIngredientObject);
export type SuggestedIngredient = z.output<typeof suggestedIngredientObject>;

export const ingredientSuggestionSchema = z.object({
  ingredients: z.array(suggestedIngredientSchema).max(40),
});
export type IngredientSuggestion = z.output<typeof ingredientSuggestionSchema>;

export function ingredientsSystemPrompt(request: IngredientsRequest): string {
  const servings = request.servings ?? 4;
  return `You complete the ingredient list of a recipe. Reply with one JSON object only: {"ingredients": [...]}. Names and lines in ${LANGUAGE_NAMES[request.uiLanguage as Language]}.

Each ingredient:
{ "rawText": string, "name": string, "quantity": number|null, "unit": one of [${UNIT_CODES.join(', ')}]|null, "unitText": string|null, "preparation": string|null, "optional": boolean, "amountBasis": "steps"|"estimate"|"none" }

Rules:
- Suggest only what this dish needs. Never repeat an ingredient of the list "existing" (also not under another spelling or in the plural).
- If the method names an amount for an ingredient, use exactly that amount and set "amountBasis": "steps". Otherwise give a typical amount for ${servings} servings and set "amountBasis": "estimate"; when you cannot say, use null amounts and "none".
- "name" is the food only ("spaghetti"), "preparation" the cut or state ("finely chopped"). Never put amounts in "name".
- "unit" must be one of the codes above or null; write any other unit in "unitText".
- Keep it short: salt, pepper and oil only when the dish needs them. At most 25 lines.
- These are suggestions the user will check. Never give nutrition, prices or cooking times.`;
}

export type IngredientsResult =
  | { ok: true; suggestion: IngredientSuggestion; promptVersion: string; model: string }
  | { ok: false; reason: 'invalid' | 'model_error' };

export async function suggestIngredients(
  request: IngredientsRequest,
  callModel: CallModel,
): Promise<IngredientsResult> {
  const user = JSON.stringify({
    title: request.title,
    servings: request.servings,
    method: request.steps,
    existing: request.existing,
  });
  const result = await askStructured({
    system: ingredientsSystemPrompt(request),
    user,
    schema: ingredientSuggestionSchema,
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'model_error' ? 'model_error' : 'invalid' };
  }
  return {
    ok: true,
    suggestion: result.data,
    promptVersion: INGREDIENTS_PROMPT_VERSION,
    model: result.model,
  };
}
