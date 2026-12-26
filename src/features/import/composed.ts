// The app's side of a recipe the AI wrote (docs/adr/0015): what is asked, the answer as a
// normal import draft, and the checks our own code makes on it. Pure.
import type { DietWords } from '@/features/diets/dietWords';
import { validateOptimized } from '@/features/optimize/foodSafety';
import type { Language } from '@/i18n/languages';

import type { Composed, ComposeRequest } from './ai/compose';
import { draftRecipeSchema, type DraftRecipe } from './draft';

/** What the user can say before the AI writes; empty means "up to the AI". */
export type ComposeWishes = {
  servings: number;
  maxMinutes: number | null;
  wish: string;
  /** Respect the diet profile from Settings. */
  useProfile: boolean;
};

type RequestInput = {
  name: string;
  wishes: ComposeWishes;
  profile: DietWords;
  given?: { ingredients: readonly string[]; steps: readonly string[] };
  language: Language;
  catalog: ComposeRequest['catalog'];
};

const clean = (items: readonly string[], length: number, max: number) =>
  items
    .map((item) => item.trim().slice(0, length))
    .filter(Boolean)
    .slice(0, max);

/** The request, cut to what the function accepts, so a long recipe is never refused. */
export function composeRequestFor({
  name,
  wishes,
  profile,
  given,
  language,
  catalog,
}: RequestInput): ComposeRequest {
  return {
    name: name.trim().slice(0, 120),
    servings: Math.min(100, Math.max(1, wishes.servings)),
    maxMinutes: wishes.maxMinutes,
    wish: wishes.wish.trim().slice(0, 300),
    diets: wishes.useProfile ? clean(profile.diets, 60, 10) : [],
    without: wishes.useProfile ? clean(profile.without, 60, 14) : [],
    given: {
      ingredients: clean(given?.ingredients ?? [], 160, 80),
      steps: clean(given?.steps ?? [], 1000, 40),
    },
    uiLanguage: language,
    catalog,
  };
}

/** The AI's recipe as a draft like any other import. Groups become group labels on the lines. */
export function composedToDraft(
  recipe: Composed,
  options: { title: string; servings: number; language: Language; sourceName: string },
): DraftRecipe {
  // Lines without a group go first: in the form a line belongs to the heading above it.
  const groups = [...recipe.ingredientGroups].sort(
    (a, b) => Number(a.label !== null) - Number(b.label !== null),
  );
  return draftRecipeSchema.parse({
    title: { value: options.title.trim(), confidence: 'high' },
    description: recipe.description,
    language: options.language,
    // The amounts were asked for exactly this number, so there is nothing to ask back.
    servings: { value: options.servings, confidence: 'high' },
    yieldNote: recipe.yieldNote,
    servingSize: recipe.servingSize,
    prepMin: recipe.prepMin,
    cookMin: recipe.cookMin,
    restMin: recipe.restMin,
    difficulty: recipe.difficulty,
    cuisine: recipe.cuisine,
    course: recipe.course,
    tags: recipe.tags,
    themes: recipe.themes,
    ingredients: groups.flatMap((group) =>
      group.items.map((item) => ({
        rawText: [item.quantity, item.unit ?? item.unitText, item.name].filter(Boolean).join(' '),
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        unitText: item.unitText,
        preparation: item.preparation,
        groupLabel: group.label,
        optional: item.optional,
      })),
    ),
    steps: recipe.steps,
    appliances: recipe.appliances,
    notes: recipe.notes,
    goodToKnow: recipe.goodToKnow,
    localDishName: recipe.localDishName === options.title.trim() ? null : recipe.localDishName,
    origin: recipe.origin,
    source: { kind: 'ai', name: options.sourceName },
  });
}

export type CoreTemperatureWarning = { step: number; stated: number; min: number };

/**
 * Core temperatures in the draft below the food-safety table. Shown as a warning, not refused:
 * a pink steak is the user's choice, but not the AI's to make quietly.
 */
export function coreTemperatureWarnings(draft: DraftRecipe): CoreTemperatureWarning[] {
  const steps = draft.steps.map(({ text, temperatureC, durationMin }) => ({
    text,
    temperatureC,
    durationMin,
  }));
  const worst = new Map<number, CoreTemperatureWarning>();
  for (const violation of validateOptimized({
    ingredientNames: draft.ingredients.map((row) => row.name),
    original: steps,
    optimized: steps.map((step) => ({ ...step, from: null })),
  })) {
    if (violation.kind !== 'coreTemperature') continue;
    const step = violation.stepIndex + 1;
    if ((worst.get(step)?.min ?? 0) >= violation.min) continue;
    worst.set(step, { step, stated: violation.stated, min: violation.min });
  }
  return [...worst.values()];
}
