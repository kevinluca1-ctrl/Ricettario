import type {
  Difficulty,
  SpiceLevel,
  IngredientAlternative,
  RecipeAppliance,
  ScalingRule,
} from '@/db/schema/types';
import type { Language } from '@/i18n/languages';
import { newId } from '@/lib/id';
import { numberToInput, parseOptionalNumber, parseQuantity, quantityToInput } from './format';
import {
  recipeInputSchema,
  type RecipeInput,
  type RecipeInputDraft,
  type StepPhotoInput,
} from './schema';
import type { UnitCode } from './units';

/**
 * Form state. Numbers are kept as typed text so "1," does not jump around while
 * typing. Ingredient groups are header rows in the list, so they can be dragged
 * like ingredients; on save each ingredient gets the label of the header above it.
 */
export type IngredientFormItem = {
  key: string;
  kind: 'ingredient';
  ingredientId: string | null;
  rawText: string;
  quantity: string;
  unit: UnitCode | null;
  preparation: string;
  optional: boolean;
  scalingRule: ScalingRule;
  alternatives: IngredientAlternative[];
  includeInNutrition: boolean;
};

export type GroupFormItem = { key: string; kind: 'group'; label: string };

export type IngredientFormRow = IngredientFormItem | GroupFormItem;

export type StepFormRow = {
  key: string;
  /** Saved step id; keeps the step's photos attached when the recipe is saved again. */
  id?: string;
  text: string;
  temperature: string;
  minutes: string;
  timer: boolean;
  /** Photos meant for cooking mode. Files are stored as soon as they are picked. */
  photos: StepPhotoInput[];
};

export type RecipeFormValues = {
  title: string;
  description: string;
  servings: string;
  yieldNote: string;
  cuisine: string;
  course: string;
  tags: string[];
  difficulty: Difficulty | null;
  spiceLevel: SpiceLevel | null;
  prepMin: string;
  cookMin: string;
  restMin: string;
  notes: string;
  goodToKnow: string;
  sourceAttribution: string;
  dishLocalName: string;
  /** Set when the dish was picked from Wikidata; not shown in the form. */
  wikidataId: string;
  ingredients: IngredientFormRow[];
  steps: StepFormRow[];
  origins: RecipeInput['origins'];
  themeIds: string[];
  appliances: RecipeAppliance[];
};

/** Top-level fields that can carry an error message (an i18n key in `recipes`). */
export type RecipeFormField =
  Exclude<keyof RecipeFormValues, 'ingredients' | 'steps'> | 'ingredients' | 'steps';
export type RecipeFormErrors = Partial<Record<RecipeFormField, string>>;

export function emptyIngredient(): IngredientFormItem {
  return {
    key: newId(),
    kind: 'ingredient',
    ingredientId: null,
    rawText: '',
    quantity: '',
    unit: null,
    preparation: '',
    optional: false,
    scalingRule: 'linear',
    alternatives: [],
    includeInNutrition: false,
  };
}

export function emptyStep(): StepFormRow {
  return { key: newId(), text: '', temperature: '', minutes: '', timer: false, photos: [] };
}

export function toFormValues(input: RecipeInput | null, language: Language): RecipeFormValues {
  const num = (value: number | null) => numberToInput(value, language);
  if (!input) {
    return {
      title: '',
      description: '',
      servings: '4',
      yieldNote: '',
      cuisine: '',
      course: '',
      tags: [],
      difficulty: null,
      spiceLevel: null,
      prepMin: '',
      cookMin: '',
      restMin: '',
      notes: '',
      goodToKnow: '',
      sourceAttribution: '',
      dishLocalName: '',
      wikidataId: '',
      ingredients: [],
      steps: [],
      origins: [],
      themeIds: [],
      appliances: [],
    };
  }

  const ingredients: IngredientFormRow[] = [];
  let currentGroup: string | null = null;
  for (const item of input.ingredients) {
    if (item.groupLabel !== currentGroup) {
      currentGroup = item.groupLabel;
      // Ingredients without a group after a group are rare; they simply join that group.
      if (currentGroup) ingredients.push({ key: newId(), kind: 'group', label: currentGroup });
    }
    ingredients.push({
      key: newId(),
      kind: 'ingredient',
      ingredientId: item.ingredientId,
      rawText: item.rawText,
      quantity: quantityToInput(item.quantity, item.unit, language),
      unit: item.unit,
      preparation: item.preparation ?? '',
      optional: item.optional,
      scalingRule: item.scalingRule,
      alternatives: item.alternatives,
      includeInNutrition: item.includeInNutrition,
    });
  }

  return {
    title: input.title,
    description: input.description ?? '',
    servings: num(input.servingsBase),
    yieldNote: input.yieldNote ?? '',
    cuisine: input.cuisine ?? '',
    course: input.course ?? '',
    tags: input.tags,
    difficulty: input.difficulty,
    spiceLevel: input.spiceLevel,
    prepMin: num(input.prepMin),
    cookMin: num(input.cookMin),
    restMin: num(input.restMin),
    notes: input.notes ?? '',
    goodToKnow: input.goodToKnow ?? '',
    sourceAttribution: input.sourceAttribution ?? '',
    dishLocalName: input.dishLocalName ?? '',
    wikidataId: input.wikidataId ?? '',
    ingredients,
    steps: input.steps.map((step) => ({
      key: newId(),
      ...(step.id ? { id: step.id } : {}),
      text: step.text,
      temperature: num(step.temperatureC),
      minutes:
        step.durationSec === null ? '' : num(Math.round((step.durationSec / 60) * 100) / 100),
      timer: step.timer,
      photos: step.photos,
    })),
    origins: input.origins,
    themeIds: input.themeIds,
    appliances: input.appliances,
  };
}

export type FormConversion =
  { ok: true; input: RecipeInput } | { ok: false; errors: RecipeFormErrors };

/** Validates the form and turns it into a recipe ready for the repository. */
export function fromFormValues(values: RecipeFormValues): FormConversion {
  const errors: RecipeFormErrors = {};
  const number = (field: RecipeFormField, text: string, parse = parseOptionalNumber) => {
    const parsed = parse(text);
    if (!parsed.ok) {
      errors[field] = 'validation.invalidNumber';
      return null;
    }
    return parsed.value;
  };

  const servings = number('servings', values.servings);
  const prepMin = number('prepMin', values.prepMin);
  const cookMin = number('cookMin', values.cookMin);
  const restMin = number('restMin', values.restMin);

  const ingredients: NonNullable<RecipeInputDraft['ingredients']> = [];
  let groupLabel: string | null = null;
  for (const row of values.ingredients) {
    if (row.kind === 'group') {
      groupLabel = row.label.trim() || null;
      continue;
    }
    const quantity = parseQuantity(row.quantity);
    if (!quantity.ok) errors.ingredients = 'validation.invalidNumber';
    ingredients.push({
      ingredientId: row.ingredientId,
      rawText: row.rawText,
      quantity: quantity.ok ? quantity.value : null,
      unit: row.unit,
      preparation: row.preparation,
      groupLabel,
      optional: row.optional,
      scalingRule: row.scalingRule,
      alternatives: row.alternatives,
      includeInNutrition: row.includeInNutrition,
    });
  }

  const steps: NonNullable<RecipeInputDraft['steps']> = values.steps.map((step) => {
    const temperature = parseOptionalNumber(step.temperature);
    const minutes = parseOptionalNumber(step.minutes);
    if (!temperature.ok || !minutes.ok) errors.steps = 'validation.invalidNumber';
    return {
      ...(step.id ? { id: step.id } : {}),
      text: step.text,
      temperatureC: temperature.ok ? temperature.value : null,
      durationSec: minutes.ok && minutes.value !== null ? Math.round(minutes.value * 60) : null,
      timer: step.timer,
      photos: step.photos,
    };
  });

  const draft: RecipeInputDraft = {
    title: values.title,
    description: values.description,
    // An empty servings field is an error, not "use the default".
    servingsBase: servings ?? Number.NaN,
    yieldNote: values.yieldNote,
    cuisine: values.cuisine,
    course: values.course,
    tags: values.tags,
    difficulty: values.difficulty,
    spiceLevel: values.spiceLevel,
    prepMin,
    cookMin,
    restMin,
    notes: values.notes,
    goodToKnow: values.goodToKnow,
    sourceAttribution: values.sourceAttribution,
    dishLocalName: values.dishLocalName,
    wikidataId: values.wikidataId,
    ingredients,
    steps,
    origins: values.origins,
    themeIds: values.themeIds,
    appliances: values.appliances,
  };

  const result = recipeInputSchema.safeParse(draft);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const [head] = issue.path;
      const field = (head === 'servingsBase' ? 'servings' : head) as RecipeFormField | undefined;
      if (field && !errors[field]) {
        errors[field] =
          field === 'servings' && servings === null
            ? 'validation.required'
            : issue.message.startsWith('validation.')
              ? issue.message
              : 'validation.invalidValue';
      }
    }
  }
  if (Object.keys(errors).length > 0 || !result.success) return { ok: false, errors };
  return { ok: true, input: result.data };
}

/**
 * Photo files stored while the form was open that the saved recipe does not use
 * (all of them when nothing was saved). They are deleted when the form closes.
 */
export function unsavedPhotoFiles(
  stored: readonly string[],
  saved: Pick<RecipeInput, 'steps'> | null,
): string[] {
  const used = new Set(saved?.steps.flatMap((step) => step.photos.map((photo) => photo.path)));
  return [...new Set(stored)].filter((path) => !used.has(path));
}
