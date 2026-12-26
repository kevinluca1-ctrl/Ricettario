// What a draft holds, as text for the database and back. A draft outlives an app update, so it
// is read field by field: what this version cannot read is left out, never an error. Pure.
import { z } from 'zod';

import { DIFFICULTIES, SCALING_RULES, SPICE_LEVELS } from '@/db/schema/types';
import { currentTags } from '@/db/seed/oldTags';
import { draftRecipeSchema } from '@/features/import/draft';
import type { IngredientFormRow, RecipeFormValues, StepFormRow } from '@/features/recipes/form';
import { recipeInputSchema, stepPhotoInputSchema } from '@/features/recipes/schema';
import { UNIT_CODES } from '@/features/recipes/units';
import { SUGGESTIBLE_FIELDS, type SuggestibleField } from '@/features/suggestions/candidates';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';
import { newId } from '@/lib/id';

const text = z.string().catch('');
const flag = z.boolean().catch(false);
const key = z.string().min(1).catch(newId);

/** The rows it can read; one bad row does not take the others with it. */
const rows = <T>(row: z.ZodType<T>) =>
  z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const read = row.safeParse(item);
      return read.success ? [read.data] : [];
    }),
  );

const ingredientRow: z.ZodType<IngredientFormRow> = z.discriminatedUnion('kind', [
  z.object({ key, kind: z.literal('group'), label: text }),
  z.object({
    key,
    kind: z.literal('ingredient'),
    ingredientId: z.string().nullable().catch(null),
    rawText: text,
    quantity: text,
    unit: z.enum(UNIT_CODES).nullable().catch(null),
    preparation: text,
    optional: flag,
    scalingRule: z.enum(SCALING_RULES).catch('linear'),
    alternatives: rows(
      z.object({ ingredientId: z.string().nullable().catch(null), rawText: z.string().min(1) }),
    ).catch([]),
    includeInNutrition: flag,
  }),
]);

const stepRow: z.ZodType<StepFormRow> = z.object({
  key,
  id: z.string().min(1).optional().catch(undefined),
  text,
  temperature: text,
  minutes: text,
  timer: flag,
  photos: rows(stepPhotoInputSchema).catch([]),
});

/** One reader per field of the form; a new field does not compile without one. */
const FIELDS = {
  title: z.string(),
  description: z.string(),
  servings: z.string(),
  yieldNote: z.string(),
  servingSize: z.string(),
  cuisine: z.string(),
  course: z.string(),
  // Merged since the draft was written: the tag of today.
  tags: z.array(z.string()).transform((tags) => currentTags(tags)),
  difficulty: z.enum(DIFFICULTIES).nullable(),
  spiceLevel: z.literal(SPICE_LEVELS).nullable(),
  prepMin: z.string(),
  cookMin: z.string(),
  restMin: z.string(),
  notes: z.string(),
  goodToKnow: z.string(),
  sourceAttribution: z.string(),
  dishLocalName: z.string(),
  wikidataId: z.string(),
  ingredients: rows(ingredientRow),
  steps: rows(stepRow),
  origins: recipeInputSchema.shape.origins.unwrap(),
  appliances: recipeInputSchema.shape.appliances.unwrap(),
} satisfies { [K in keyof RecipeFormValues]: z.ZodType<RecipeFormValues[K]> };

const FIELD_NAMES = Object.keys(FIELDS) as (keyof RecipeFormValues)[];

function readValues(stored: unknown): Partial<RecipeFormValues> {
  if (typeof stored !== 'object' || stored === null) return {};
  const source = stored as Record<string, unknown>;
  return Object.fromEntries(
    FIELD_NAMES.flatMap((name) => {
      const read = FIELDS[name].safeParse(source[name]);
      return read.success ? [[name, read.data]] : [];
    }),
  );
}
const formValues = z.unknown().optional().transform(readValues);

const suggested = z
  .unknown()
  .optional()
  .transform((stored): SuggestedBy => {
    const known = z.enum(['archive', 'dictionary', 'wikidata', 'ai']);
    const source = (typeof stored === 'object' && stored) || {};
    return Object.fromEntries(
      Object.entries(source).filter(
        ([name, by]) =>
          SUGGESTIBLE_FIELDS.includes(name as SuggestibleField) && known.safeParse(by).success,
      ),
    );
  });

const storedPhoto = z.object({
  path: z.string().min(1),
  thumbPath: z.string().nullable().catch(null),
  width: z.number(),
  height: z.number(),
});

const payloadSchema = z.object({
  /** The recipe form: what stands in it, and what the recipe held when the work began. */
  form: z.object({ values: formValues, base: formValues, suggested }).optional().catch(undefined),
  /** How far a new recipe from a source has come. */
  source: z
    .object({
      name: text,
      spoken: text,
      pages: rows(storedPhoto).catch([]),
      /** The page to read, for one of several recipes collected at once. */
      link: text,
      keepScans: z.boolean().catch(true),
      useCover: flag,
      useStepPhotos: flag,
      translated: flag,
      /** What the source gave: questions and form are made from it again. */
      recipe: draftRecipeSchema.nullable().catch(null),
      aiFields: rows(z.enum(SUGGESTIBLE_FIELDS)).catch([]),
      /** Still to be answered before the form, for the list of several recipes. */
      questions: z.number().catch(0),
    })
    .optional()
    .catch(undefined),
  translation: z
    .object({ texts: z.record(z.string(), z.string()), fromAi: flag, usedAi: flag })
    .optional()
    .catch(undefined),
  /** A variant or translation it was meant to become, as in the address of the screen. */
  target: z.record(z.string(), z.string()).optional().catch(undefined),
  /** Photo files stored on the way; those the recipe does not take are deleted at the end. */
  files: z.array(z.string()).catch([]),
});

export type FormWork = {
  values: RecipeFormValues;
  /** The values before anything was touched. */
  base: RecipeFormValues;
  suggested: SuggestedBy;
};
type ReadPayload = z.output<typeof payloadSchema>;
export type KeptForm = NonNullable<ReadPayload['form']>;
export type SourceWork = NonNullable<ReadPayload['source']>;
export type TranslationWork = NonNullable<ReadPayload['translation']>;
export type DraftPayload = ReadPayload;

export const writePayload = (payload: DraftPayload): string => JSON.stringify(payload);

export function readPayload(stored: string): DraftPayload {
  let json: unknown = null;
  try {
    json = JSON.parse(stored);
  } catch {
    // Not readable: an empty draft.
  }
  const read = payloadSchema.safeParse(json);
  const payload = read.success ? read.data : { files: [] };
  return Object.fromEntries(
    Object.entries(payload).filter(([, part]) => part !== undefined),
  ) as DraftPayload;
}

/** The keys of the rows are made anew whenever a form opens and mean nothing. */
const content = (value: unknown): string =>
  JSON.stringify(value, (name, inner: unknown) => (name === 'key' ? undefined : inner)) ?? '';

const sameField = (a: unknown, b: unknown) => content(a) === content(b);

export const formChanged = (base: RecipeFormValues, values: RecipeFormValues): boolean =>
  FIELD_NAMES.some((name) => !sameField(base[name], values[name]));

/**
 * The form as it was left. A field nobody touched takes what the recipe holds today: it may have
 * changed since, and so may the app.
 */
export function resumeForm(kept: KeptForm, now: RecipeFormValues): RecipeFormValues {
  const touched = FIELD_NAMES.filter(
    (name) => kept.values[name] !== undefined && !sameField(kept.values[name], kept.base[name]),
  );
  return {
    ...now,
    ...Object.fromEntries(touched.map((name) => [name, kept.values[name]])),
  };
}
