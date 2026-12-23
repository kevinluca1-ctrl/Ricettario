import { z } from 'zod';

import {
  DIFFICULTIES,
  SPICE_LEVELS,
  ORIGIN_ROLES,
  PHOTO_SOURCES,
  SCALING_RULES,
} from '@/db/schema/types';
import { UNIT_CODES } from './units';

// Error messages are i18n keys in the `recipes` namespace (validation.*).
const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .default(null);

/** A Wikidata item id such as "Q3699362"; empty means none. */
const optionalWikidataId = z
  .string()
  .trim()
  .transform((value) => (value === '' ? null : value))
  .pipe(
    z
      .string()
      .regex(/^Q\d+$/)
      .nullable(),
  )
  .nullable()
  .default(null);

const optionalNonNegativeInt = z
  .number()
  .int('validation.wholeNumber')
  .min(0, 'validation.notNegative')
  .nullable()
  .default(null);

export const recipeIngredientInputSchema = z.object({
  ingredientId: z.string().nullable().default(null),
  rawText: z.string().trim().min(1, 'validation.required'),
  quantity: z.number().positive('validation.positive').nullable().default(null),
  unit: z.enum(UNIT_CODES).nullable().default(null),
  preparation: optionalText,
  groupLabel: optionalText,
  optional: z.boolean().default(false),
  scalingRule: z.enum(SCALING_RULES).default('linear'),
  includeInNutrition: z.boolean().default(false),
  alternatives: z
    .array(
      z.object({
        ingredientId: z.string().nullable().default(null),
        rawText: z.string().trim().min(1, 'validation.required'),
      }),
    )
    .default([]),
});

/** A photo of a preparation step. `id` is set for photos that are already saved. */
export const stepPhotoInputSchema = z.object({
  id: z.string().min(1).optional(),
  path: z.string().min(1),
  thumbPath: z.string().min(1).nullable().default(null),
  width: z.number().int().positive().nullable().default(null),
  height: z.number().int().positive().nullable().default(null),
  /** Where it comes from; left out for the user's own photos. */
  attribution: z
    .object({
      source: z.enum(PHOTO_SOURCES).exclude(['own']),
      author: z.string().nullable(),
      license: z.string().nullable(),
      licenseUrl: z.string().nullable(),
      sourceUrl: z.string().nullable(),
    })
    .optional(),
});

export const recipeStepInputSchema = z.object({
  /** Saved step id, so its photos stay attached when the recipe is edited. */
  id: z.string().min(1).optional(),
  text: z.string().trim().min(1, 'validation.required'),
  temperatureC: z
    .number()
    .min(-50, 'validation.outOfRange')
    .max(400, 'validation.outOfRange')
    .nullable()
    .default(null),
  durationSec: optionalNonNegativeInt,
  timer: z.boolean().default(false),
  photos: z.array(stepPhotoInputSchema).default([]),
});

export const recipeOriginInputSchema = z.object({
  placeId: z.string().min(1),
  role: z.enum(ORIGIN_ROLES).default('primary'),
});

export const recipeInputSchema = z
  .object({
    title: z.string().trim().min(1, 'validation.required'),
    description: optionalText,
    servingsBase: z.number().positive('validation.positive').default(4),
    yieldNote: optionalText,
    cuisine: optionalText,
    course: optionalText,
    tags: z
      .array(z.string().trim().min(1))
      .default([])
      .transform((tags) => [...new Set(tags)]),
    difficulty: z.enum(DIFFICULTIES).nullable().default(null),
    spiceLevel: z.literal(SPICE_LEVELS).nullable().default(null),
    prepMin: optionalNonNegativeInt,
    cookMin: optionalNonNegativeInt,
    restMin: optionalNonNegativeInt,
    notes: optionalText,
    goodToKnow: optionalText,
    sourceAttribution: optionalText,
    dishLocalName: optionalText,
    wikidataId: optionalWikidataId,
    ingredients: z.array(recipeIngredientInputSchema).default([]),
    steps: z.array(recipeStepInputSchema).default([]),
    origins: z.array(recipeOriginInputSchema).default([]),
    appliances: z
      .array(
        z.object({
          termId: z.string().min(1),
          optional: z.boolean().default(false),
          alternatives: z.array(z.string().min(1)).default([]),
        }),
      )
      .default([]),
    themeIds: z
      .array(z.string().min(1))
      .default([])
      .transform((ids) => [...new Set(ids)]),
  })
  .refine((recipe) => recipe.origins.filter((o) => o.role === 'primary').length <= 1, {
    message: 'validation.onePrimaryOrigin',
    path: ['origins'],
  });

/** What the form produces (before defaults). */
export type RecipeInputDraft = z.input<typeof recipeInputSchema>;
/** Validated, normalised recipe ready to be stored. */
export type RecipeInput = z.output<typeof recipeInputSchema>;
export type RecipeIngredientInput = z.output<typeof recipeIngredientInputSchema>;
export type RecipeStepInput = z.output<typeof recipeStepInputSchema>;
export type StepPhotoInput = z.output<typeof stepPhotoInputSchema>;
