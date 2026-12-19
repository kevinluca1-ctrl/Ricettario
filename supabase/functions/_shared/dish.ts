// GENERATED from src/features/import/ai/dish.ts by scripts/sync-functions.mjs. Do not edit here.
// AI fallback for a dish the app does not know (docs/PLAN.md 6.10, level 6): from the dish
// name alone, suggests its names, cuisine, course, difficulty, typical times, origin and
// themes. A suggestion only: the app marks every value as "AI draft" and the user keeps or
// removes it. Shared with the Edge Function like extract.ts (zod and relative imports only).
import { z } from 'zod';

import { MODEL, type CallModel, type ModelMessage } from './extract.ts';

export const DISH_PROMPT_VERSION = 'dish-1';

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

const name = z.string().trim().min(1).max(120);
const optionalName = name.nullish().transform((value) => value ?? null);
const minutes = z
  .number()
  .int()
  .min(0)
  .max(24 * 60)
  .nullish()
  .transform((value) => value ?? null);

export const dishSuggestionSchema = z.object({
  /** Name of the dish in each app language and in its home language. */
  names: z
    .object({
      de: optionalName.optional(),
      en: optionalName.optional(),
      it: optionalName.optional(),
      local: optionalName.optional(),
    })
    .default({}),
  cuisine: optionalName.default(null),
  course: optionalName.default(null),
  difficulty: z
    .enum(['easy', 'medium', 'hard'])
    .nullish()
    .transform((value) => value ?? null),
  prepMin: minutes,
  cookMin: minutes,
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
  themes: z.array(name).max(5).default([]),
  confidence: z.enum(['high', 'medium', 'low']).default('low'),
});

export type DishSuggestion = z.output<typeof dishSuggestionSchema>;

export type DishInput = { name: string; uiLanguage: 'de' | 'en' | 'it' };

export type DishResult =
  | { ok: true; dish: DishSuggestion; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_dish' | 'invalid' | 'model_error' };

export function dishSystemPrompt(uiLanguage: DishInput['uiLanguage']): string {
  return `You help fill in a recipe form for a dish the user typed. You get the name of one dish. Reply with one JSON object only.

If the text is not the name of a dish or drink, reply with {"notADish": true}.

JSON shape (use null where you do not know; never invent):
{
  "names": {"de": string|null, "en": string|null, "it": string|null, "local": string|null},  // "local" = name in the dish's home language
  "cuisine": string|null,        // e.g. "Italian"; in ${LANGUAGE_NAMES[uiLanguage]}
  "course": string|null,         // e.g. "Dessert", "Main course"; in ${LANGUAGE_NAMES[uiLanguage]}
  "difficulty": "easy"|"medium"|"hard"|null,
  "prepMin": integer|null, "cookMin": integer|null,   // typical home-cooking minutes
  "origin": {"placeName": string, "countryCode": "XX"|null}|null,   // place of origin, in English
  "themes": string[],            // occasions such as "Christmas", "Easter"; [] if none
  "confidence": "high"|"medium"|"low"
}

Rules:
- Only state what is commonly known about the dish. If you are unsure, use null and "low" confidence.
- These are suggestions the user will check. Never give amounts, nutrition, prices or scaled values.`;
}

function objectFromAnswer(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** Suggests the dish's facts; one retry that tells the model what was wrong. Never throws. */
export async function suggestDish(input: DishInput, callModel: CallModel): Promise<DishResult> {
  const dish = input.name.trim().slice(0, 120);
  if (dish.length < 2) return { ok: false, reason: 'invalid' };
  const system = dishSystemPrompt(input.uiLanguage);
  const messages: ModelMessage[] = [{ role: 'user', content: `Dish: ${JSON.stringify(dish)}` }];
  for (let attempt = 0; attempt < 2; attempt++) {
    let answer: string;
    try {
      answer = await callModel(system, messages);
    } catch {
      return { ok: false, reason: 'model_error' };
    }
    const json = objectFromAnswer(answer);
    if (typeof json === 'object' && json !== null && 'notADish' in json) {
      return { ok: false, reason: 'not_a_dish' };
    }
    const parsed = dishSuggestionSchema.safeParse(json);
    if (parsed.success) {
      return { ok: true, dish: parsed.data, promptVersion: DISH_PROMPT_VERSION, model: MODEL };
    }
    const problem =
      json === undefined
        ? 'The answer was not a JSON object.'
        : parsed.error.issues
            .slice(0, 8)
            .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
            .join('\n');
    messages.push(
      { role: 'assistant', content: answer },
      {
        role: 'user',
        content: `That answer was not valid:\n${problem}\nReply again with the corrected JSON object only.`,
      },
    );
  }
  return { ok: false, reason: 'invalid' };
}
