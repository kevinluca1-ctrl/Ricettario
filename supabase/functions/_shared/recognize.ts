// GENERATED from src/features/import/ai/recognize.ts by scripts/sync-functions.mjs. Do not edit here.
// "Recognise a dish from a photo" (docs/PLAN.md 6.4): the AI looks at one photo and offers up
// to three candidate dishes, the ingredients it likely contains, and at most three questions
// that would tell the candidates apart. Only real doubts are asked. Suggestions only: the
// user chooses, and the result goes into the normal import review. Shared with the Edge
// Function.
import { z } from 'zod';

import type { CallModel, ContentBlock } from './extract.ts';
import { askStructured } from './structured.ts';

export const RECOGNIZE_PROMPT_VERSION = 'recognize-1';
const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;
export const MAX_PHOTO_CHARS = 7_000_000;

export const recognizeRequestSchema = z.object({
  image: z.object({
    mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(1).max(MAX_PHOTO_CHARS),
  }),
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
});
export type RecognizeRequest = z.output<typeof recognizeRequestSchema>;

const label = z.string().trim().min(1).max(120);

export const recognitionSchema = z.object({
  candidates: z
    .array(
      z.object({
        name: label,
        confidence: z.enum(['high', 'medium', 'low']),
        why: z.string().trim().max(200).default(''),
      }),
    )
    .min(1)
    .max(3),
  likelyIngredients: z.array(label).max(20).default([]),
  questions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        question: z.string().trim().min(1).max(160),
        options: z.array(label).min(2).max(5),
      }),
    )
    .max(3)
    .default([]),
});
export type Recognition = z.output<typeof recognitionSchema>;

export function recognizeSystemPrompt(language: keyof typeof LANGUAGE_NAMES): string {
  return `You identify a cooked dish from a photo for a recipe archive. Write in ${LANGUAGE_NAMES[language]}. Reply with one JSON object only, or {"notFood": true} if the photo shows no dish:
{"candidates":[{"name": string, "confidence": "high"|"medium"|"low", "why": string}], "likelyIngredients": string[], "questions":[{"id": string, "question": string, "options": string[]}]}

Rules:
- At most three candidate dishes, most likely first. Use the dish's common name.
- likelyIngredients: plain ingredient names that are visible or typical for the top candidate. No amounts.
- questions: ask only what you cannot see and that would change the answer (for example "Is it baked or fried?"). If the top candidate is clear, return no questions. At most three, each with 2 to 5 short options.
- You are guessing from a picture: never claim certainty, never give nutrition, amounts or allergen statements.`;
}

export type RecognizeResult =
  | { ok: true; recognition: Recognition; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_dish' | 'invalid' | 'model_error' };

export async function recognizeDish(
  request: RecognizeRequest,
  callModel: CallModel,
): Promise<RecognizeResult> {
  const user: ContentBlock[] = [
    {
      type: 'image',
      source: { type: 'base64', media_type: request.image.mediaType, data: request.image.data },
    },
    { type: 'text', text: 'What dish is this?' },
  ];
  const result = await askStructured({
    system: recognizeSystemPrompt(request.uiLanguage),
    user,
    schema: recognitionSchema,
    refuseKey: 'notFood',
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'refused' ? 'not_a_dish' : result.reason };
  }
  return {
    ok: true,
    recognition: result.data,
    promptVersion: RECOGNIZE_PROMPT_VERSION,
    model: result.model,
  };
}
