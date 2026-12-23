// GENERATED from src/features/import/ai/family.ts by scripts/sync-functions.mjs. Do not edit here.
// "Dish family" (docs/PLAN.md 6.9): the AI names the family a dish belongs to, its local
// names and places, one to three key differences between them, and whether the origin is
// agreed, disputed or unknown, with each claim. Suggestions only: the user reviews them
// and nothing is saved before that. Shared with the Edge Function.
import { z } from 'zod';

import type { CallModel } from './extract.ts';
import { askStructured } from './structured.ts';

export const FAMILY_PROMPT_VERSION = 'family-1';
const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export const familyRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  localDishName: z.string().trim().max(200).nullish(),
  cuisine: z.string().trim().max(80).nullish(),
  ingredients: z.array(z.string().max(120)).max(40).default([]),
  /** Families the user already has, so the model reuses a name instead of making a new one. */
  knownFamilies: z.array(z.string().max(120)).max(100).default([]),
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
});
export type FamilyRequest = z.output<typeof familyRequestSchema>;

const name = z.string().trim().min(1).max(120);

export const familySuggestionSchema = z.object({
  /** Name of the family in the UI language, e.g. "Filled pastries in layered dough". */
  familyLabel: name,
  description: z.string().trim().max(400).default(''),
  members: z
    .array(
      z.object({
        localName: name,
        /** Language code or name of the local name, e.g. "tr", "Turkish". */
        language: z.string().trim().max(40).nullish(),
        placeName: z.string().trim().max(80).nullish(),
        countryCode: z
          .string()
          .regex(/^[A-Z]{2}$/)
          .nullish(),
        keyDifferences: z.array(z.string().trim().min(1).max(160)).max(3).default([]),
      }),
    )
    .min(1)
    .max(10),
  originStatus: z.enum(['agreed', 'disputed', 'unknown']),
  originNote: z.string().trim().max(500).default(''),
  claims: z
    .array(
      z.object({
        placeName: name,
        countryCode: z
          .string()
          .regex(/^[A-Z]{2}$/)
          .nullish(),
        note: z.string().trim().max(300).default(''),
      }),
    )
    .max(6)
    .default([]),
  confidence: z.enum(['high', 'medium', 'low']).default('low'),
});
export type FamilySuggestion = z.output<typeof familySuggestionSchema>;

export function familySystemPrompt(request: FamilyRequest): string {
  return `You place a dish in a dish family for a recipe archive. Write in ${LANGUAGE_NAMES[request.uiLanguage]}, but keep local dish names in their own language. Reply with one JSON object only, or {"notADish": true}:
{"familyLabel": string, "description": string, "members": [{"localName": string, "language": string|null, "placeName": string|null, "countryCode": "XX"|null, "keyDifferences": string[]}], "originStatus": "agreed"|"disputed"|"unknown", "originNote": string, "claims": [{"placeName": string, "countryCode": "XX"|null, "note": string}], "confidence": "high"|"medium"|"low"}
${request.knownFamilies.length ? `\nThe user already has these families. Use one of them exactly if the dish belongs to it: ${request.knownFamilies.join('; ')}.\n` : ''}
Rules:
- "members" lists this dish and its close relatives elsewhere (for example borek and burek), each with at most three short key differences from the family's core idea.
- originStatus: "agreed" only if historians broadly agree; "disputed" if several places claim it (put each claim in "claims" with a neutral one-line note, never take a side); otherwise "unknown".
- Only state what is commonly documented. If unsure, use "unknown" and "low" confidence. Do not invent history.
- These are suggestions the user will check.`;
}

export type FamilyResult =
  | { ok: true; family: FamilySuggestion; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_dish' | 'invalid' | 'model_error' };

export async function suggestFamily(
  request: FamilyRequest,
  callModel: CallModel,
): Promise<FamilyResult> {
  const result = await askStructured({
    system: familySystemPrompt(request),
    user: JSON.stringify({
      title: request.title,
      localName: request.localDishName ?? null,
      cuisine: request.cuisine ?? null,
      ingredients: request.ingredients,
    }),
    schema: familySuggestionSchema,
    refuseKey: 'notADish',
    callModel,
  });
  if (!result.ok)
    return { ok: false, reason: result.reason === 'refused' ? 'not_a_dish' : result.reason };
  return {
    ok: true,
    family: result.data,
    promptVersion: FAMILY_PROMPT_VERSION,
    model: result.model,
  };
}
