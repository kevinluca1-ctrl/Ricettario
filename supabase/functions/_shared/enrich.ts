// GENERATED from src/features/import/ai/enrich.ts by scripts/sync-functions.mjs. Do not edit here.
// Fills in what a recipe source leaves empty (docs/PLAN.md 6.10, TheMealDB plus AI): cuisine,
// course, tags, themes (including historical and seasonal ones), origin, local name,
// difficulty and times. The model sees the title, the source's own labels, the ingredient
// names and the start of the method, plus the names the app's library already has, so it
// prefers those. A suggestion only: every value is marked "AI draft" until the user keeps it.
// Shared with the Edge Function (zod and relative imports only).
import { z } from 'zod';

import type { CallModel } from './extract.ts';
import { askStructured } from './structured.ts';

export const ENRICH_PROMPT_VERSION = 'enrich-3';

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;
type Language = keyof typeof LANGUAGE_NAMES;

const name = z.string().trim().min(1).max(80);
const list = (max: number) => z.array(name).max(max);

export const enrichRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  area: z.string().trim().max(80).nullish(),
  category: z.string().trim().max(80).nullish(),
  tags: z.array(z.string().max(60)).max(20).default([]),
  ingredients: z.array(z.string().max(120)).max(80).default([]),
  /** The start of the method, enough to tell the technique. */
  instructions: z.string().max(3000).default(''),
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
  /** Names the app's library has (in the UI language), for the model to choose from. */
  catalog: z
    .object({
      themes: z.array(z.string().max(80)).max(400).default([]),
      tags: z.array(z.string().max(80)).max(400).default([]),
      cuisines: z.array(z.string().max(80)).max(200).default([]),
      courses: z.array(z.string().max(80)).max(100).default([]),
    })
    .default({ themes: [], tags: [], cuisines: [], courses: [] }),
});
export type EnrichRequest = z.output<typeof enrichRequestSchema>;

const optionalName = name.nullish().transform((value) => value ?? null);
const minutes = z
  .number()
  .int()
  .min(0)
  .max(24 * 60)
  .nullish()
  .transform((value) => value ?? null);

export const enrichmentSchema = z.object({
  localDishName: optionalName.default(null),
  cuisine: optionalName.default(null),
  course: optionalName.default(null),
  tags: list(12).default([]),
  themes: list(6).default([]),
  difficulty: z
    .enum(['easy', 'medium', 'hard'])
    .nullish()
    .transform((value) => value ?? null),
  servings: z
    .number()
    .int()
    .min(1)
    .max(40)
    .nullish()
    .transform((value) => value ?? null),
  prepMin: minutes,
  cookMin: minutes,
  restMin: minutes,
  origin: z
    .object({
      placeName: name,
      countryCode: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .nullish()
        .transform((value) => value ?? null),
    })
    .nullish()
    .transform((value) => value ?? null),
  /** Extra: a text that is too long or odd is left out instead of failing the answer. */
  goodToKnow: z.string().trim().min(1).max(1500).nullable().catch(null).default(null),
  confidence: z.enum(['high', 'medium', 'low']).default('low'),
});
export type Enrichment = z.output<typeof enrichmentSchema>;

export function enrichSystemPrompt(request: EnrichRequest): string {
  const lists = (label: string, items: readonly string[]) =>
    items.length > 0 ? `${label}: ${items.join('; ')}\n` : '';
  return `You complete the empty fields of a recipe form. You get one recipe from an open recipe database (title, its category and area, ingredients, the start of the method). Reply with one JSON object only. Names in ${LANGUAGE_NAMES[request.uiLanguage as Language]}.

JSON shape (use null or [] where you do not know; never invent):
{
  "localDishName": string|null,   // the dish's name in its home language, when it differs from the title
  "cuisine": string|null,
  "course": string|null,         // the kind of meal, e.g. main course, starter, dessert, side dish; always give it when you can tell
  "tags": string[],              // up to 12: diet, main ingredient, technique, occasion, season
  "themes": string[],            // up to 6 cultural, historical or seasonal themes, e.g. "Roman cuisine", "cucina povera", "Christmas", "Street food"
  "difficulty": "easy"|"medium"|"hard"|null,
  "servings": integer|null,
  "prepMin": integer|null, "cookMin": integer|null, "restMin": integer|null,
  "origin": {"placeName": string, "countryCode": "XX"|null}|null,   // place of origin, in English
  "goodToKnow": string|null,     // 40 to 100 words about the dish: where it is common, its occasion, what sets it apart; null when unsure
  "confidence": "high"|"medium"|"low"
}

The app's library already has these names. Use one of them exactly whenever it fits; only when none fits, write a plain, common name:
${lists('Themes', request.catalog.themes)}${lists('Tags', request.catalog.tags)}${lists('Cuisines', request.catalog.cuisines)}${lists('Courses', request.catalog.courses)}
Rules:
- Only state what is commonly known about the dish. If you are unsure, use null or [] and "low" confidence. Themes and tags must be true of this dish, not just plausible.
- The database's category is usually a main ingredient or a diet (Pork, Pasta, Vegan), not the course: decide the course from the dish itself.
- Times and servings are typical for the dish at home, read from the method if it says them.
- These are suggestions the user will check. Never give nutrition, prices or scaled amounts.`;
}

export type EnrichResult =
  | { ok: true; enrichment: Enrichment; promptVersion: string; model: string }
  | { ok: false; reason: 'invalid' | 'model_error' };

export async function enrichRecipe(
  request: EnrichRequest,
  callModel: CallModel,
): Promise<EnrichResult> {
  const user = JSON.stringify({
    title: request.title,
    category: request.category ?? null,
    area: request.area ?? null,
    tags: request.tags,
    ingredients: request.ingredients,
    method: request.instructions,
  });
  const result = await askStructured({
    system: enrichSystemPrompt(request),
    user,
    schema: enrichmentSchema,
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'model_error' ? 'model_error' : 'invalid' };
  }
  return {
    ok: true,
    enrichment: result.data,
    promptVersion: ENRICH_PROMPT_VERSION,
    model: result.model,
  };
}
