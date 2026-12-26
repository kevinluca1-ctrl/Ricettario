// GENERATED from src/features/import/draft.ts by scripts/sync-functions.mjs. Do not edit here.
// The draft recipe contract (docs/PLAN.md 6.1 to 6.3): what every importer returns,
// the JSON-LD parser, the TheMealDB importer and the AI Edge Function alike. A draft is
// never saved as it is: the app maps it to term, ingredient and place ids with pure
// functions, asks about every uncertainty, and the user confirms the review screen.
//
// Only zod and relative imports, so the Supabase Edge Function (Deno) can use this file.
import { z } from 'zod';

import { UNIT_CODES } from './units.ts';

/** Badges, not percentages: AI confidence is a ranking, not a probability (6.3). */
export const CONFIDENCES = ['high', 'medium', 'low'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

/**
 * Where the draft came from. `themealdb` is level 5 of the source ladder (F56); `ai` was
 * written by the AI for a dish name and has no original to compare with (ADR-0015).
 */
export const DRAFT_SOURCES = [
  'url',
  'pdf',
  'docx',
  'photo_text',
  'text',
  'themealdb',
  'ai',
] as const;
export type DraftSource = (typeof DRAFT_SOURCES)[number];

const LANGUAGES = ['de', 'en', 'it', 'other'] as const;

const text = z.string().trim().min(1);
const optionalText = z.string().trim().min(1).nullable().default(null);
const minutes = z
  .number()
  .int()
  .min(0)
  .max(7 * 24 * 60)
  .nullable()
  .default(null);
const confidence = z.enum(CONFIDENCES);

/** A value read from the source, with how sure the reader is about it. */
const rated = <T extends z.ZodTypeAny>(value: T) =>
  z.object({ value, confidence: confidence.default('high') });

export const draftIngredientSchema = z.object({
  /** The line as it stands in the source, e.g. "2-3 EL Mehl (Type 405)". Always kept. */
  rawText: text,
  /** Name only, e.g. "Mehl Type 405"; the app matches it to a canonical ingredient. */
  name: text,
  /** Amount as written; a range ("2-3") gives the lower value and an uncertainty. */
  quantity: z.number().positive().nullable().default(null),
  /** One of the app's unit codes, or null when there is none or it is unclear. */
  unit: z.enum(UNIT_CODES).nullable().default(null),
  /** Unit as written when it is not one of the codes, e.g. "Becher", "Msp." */
  unitText: optionalText,
  preparation: optionalText,
  groupLabel: optionalText,
  optional: z.boolean().default(false),
  confidence: confidence.default('high'),
});

export const draftStepSchema = z.object({
  text,
  durationMin: minutes,
  temperatureC: z.number().min(-50).max(400).nullable().default(null),
  /** Step images of a web recipe, in the page's order; kept with the source credit. */
  imageUrls: z.array(z.string().url()).max(20).default([]),
  confidence: confidence.default('high'),
});

/**
 * Something the reader could not decide. Each one becomes a question in the
 * clarification questionnaire; nothing low or medium is saved without an answer.
 */
export const uncertaintySchema = z.object({
  id: text,
  /**
   * The draft field it is about: "title", "servings", "ingredients.3.quantity",
   * "steps.1.temperatureC", "origin", ...
   */
  field: text,
  /** Question in the user's UI language, e.g. "Is this flour type 405 or 550?" */
  question: text,
  /** Answers to offer as buttons; the user can always type another one. */
  options: z.array(text).max(6).default([]),
  /** The reader's best guess, one of `options` when there are options. */
  suggested: optionalText,
});

export const draftSourceSchema = z.object({
  kind: z.enum(DRAFT_SOURCES),
  url: z.string().url().nullable().default(null),
  /** Site, book or person, e.g. "GialloZafferano", "Nonna Pina's notebook". */
  name: optionalText,
  author: optionalText,
  /** License or terms when the source states them. */
  license: optionalText,
});

export const draftRecipeSchema = z
  .object({
    title: rated(text),
    description: optionalText,
    /** Language the source is written in. */
    language: z.enum(LANGUAGES),
    servings: rated(z.number().positive().max(1000).nullable()).default({
      value: null,
      confidence: 'low',
    }),
    /** Yield as written when it is not people, e.g. "1 loaf", "24 cookies". */
    yieldNote: optionalText,
    /** How much one serving is, as written: "4 cookies". */
    servingSize: optionalText,
    prepMin: minutes,
    cookMin: minutes,
    restMin: minutes,
    difficulty: z.enum(['easy', 'medium', 'hard']).nullable().default(null),
    /** Free text as the reader understood it; the app maps it to its term library. */
    cuisine: optionalText,
    course: optionalText,
    tags: z.array(text).max(20).default([]),
    ingredients: z.array(draftIngredientSchema).max(200).default([]),
    steps: z.array(draftStepSchema).max(100).default([]),
    /** Special equipment by name; only what the app's library has is taken over. */
    appliances: z.array(text).max(20).default([]),
    notes: optionalText,
    /** About the dish, not about cooking it. Only an AI fills it; a source keeps its notes. */
    goodToKnow: optionalText,
    /** Main photo of a web recipe; offered as cover with the source credit, never saved silently. */
    imageUrl: z.string().url().nullable().default(null),
    /** Name of the dish in its home language when it differs from the title (F31). */
    localDishName: optionalText,
    /** Suggested origin (F31): a place name and its ISO country code, always confirmed. */
    origin: z
      .object({
        placeName: text,
        countryCode: z
          .string()
          .regex(/^[A-Z]{2}$/)
          .nullable()
          .default(null),
        confidence: confidence.default('low'),
      })
      .nullable()
      .default(null),
    /** Theme names suggested by the reader, e.g. "Christmas", "Carnival"; confirmed by the user. */
    themes: z.array(text).max(10).default([]),
    source: draftSourceSchema,
    uncertainties: z.array(uncertaintySchema).max(30).default([]),
  })
  .refine((draft) => draft.ingredients.length > 0 || draft.steps.length > 0, {
    message: 'A draft needs ingredients or steps',
    path: ['ingredients'],
  });

export type DraftRecipeInput = z.input<typeof draftRecipeSchema>;
export type DraftRecipe = z.output<typeof draftRecipeSchema>;
export type DraftIngredient = z.output<typeof draftIngredientSchema>;
export type DraftStep = z.output<typeof draftStepSchema>;
export type Uncertainty = z.output<typeof uncertaintySchema>;

/**
 * What the Edge Function sends back: the draft plus how it was made, so a result can
 * be reproduced (6.2). `prompt_version` is bumped with every prompt change.
 */
export const draftEnvelopeSchema = z.object({
  draft: draftRecipeSchema,
  reader: z.enum(['json_ld', 'themealdb', 'ai']),
  promptVersion: z.string().nullable().default(null),
  model: z.string().nullable().default(null),
  createdAt: z.number().int().positive(),
});

export type DraftEnvelope = z.output<typeof draftEnvelopeSchema>;

/**
 * Checks a reader's answer. On failure the message lists the problems, so the
 * Edge Function can send it back to the model for its one retry (6.2).
 */
export function parseDraft(
  json: unknown,
): { ok: true; draft: DraftRecipe } | { ok: false; error: string } {
  const result = draftRecipeSchema.safeParse(json);
  if (result.success) return { ok: true, draft: result.data };
  const error = result.error.issues
    .slice(0, 10)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  return { ok: false, error };
}

/** Fields the user must look at: everything not rated high, plus open questions. */
export function needsReview(draft: DraftRecipe): string[] {
  const fields: string[] = [];
  if (draft.title.confidence !== 'high') fields.push('title');
  if (draft.servings.confidence !== 'high') fields.push('servings');
  draft.ingredients.forEach((row, index) => {
    if (row.confidence !== 'high') fields.push(`ingredients.${index}`);
  });
  draft.steps.forEach((row, index) => {
    if (row.confidence !== 'high') fields.push(`steps.${index}`);
  });
  if (draft.origin) fields.push('origin');
  for (const item of draft.uncertainties) {
    if (!fields.includes(item.field)) fields.push(item.field);
  }
  return fields;
}
