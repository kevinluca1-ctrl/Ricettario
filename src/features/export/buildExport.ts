// Puts a saved recipe into the shape `recipeToText` writes: amounts scaled to the servings
// wanted and written in the export language. Numbers come from the app's own pure
// functions (scaling, nutrition); nothing here is AI.
import type { RecipeDetail } from '@/db/repositories/recipes';
import type { Language } from '@/i18n/languages';
import { computeNutrition, type NutritionInput } from '@/features/nutrition/computeNutrition';
import { ingredientLineParts } from '@/features/recipes/format';
import { scaleRecipe } from '@/features/scaling/scale';
import type { RecipeTitles } from '@/features/titles/titles';
import type { UnitSystem } from '@/features/scaling/units';

import type { RecipeExport } from './recipeText';

export type ExportOptions = {
  /** Both names in the export language, the preferred one first. */
  titles?: RecipeTitles;
  language: Language;
  servings: number;
  unitSystem: UnitSystem;
  unitLabel: (unit: string, count: number) => string;
  optionalLabel: string;
  alternativesLabel: (list: string) => string;
  /** Blocks the user may switch off. */
  macros: boolean;
  origin: boolean;
  alsoKnownAs: boolean;
  goodToKnow?: boolean;
  nutritionInputs: readonly NutritionInput[];
  originName: string | null;
  author?: string | null;
  alsoKnownAsNames: readonly string[];
  /** Names of the diets it fits; empty when that block is off. */
  diets: readonly string[];
};

export function buildRecipeExport(detail: RecipeDetail, options: ExportOptions): RecipeExport {
  const { recipe } = detail;
  const scaled = scaleRecipe(
    detail.ingredients,
    recipe.servingsBase,
    options.servings,
    options.unitSystem,
  );
  const lines = scaled.map((row) => {
    const parts = ingredientLineParts(
      {
        ...row,
        quantity: row.scaled.quantity,
        unit: row.scaled.unit,
        equivalent: row.scaled.equivalent,
      },
      {
        language: options.language,
        unitLabel: options.unitLabel,
        optionalLabel: options.optionalLabel,
        alternativesLabel: options.alternativesLabel,
      },
    );
    return {
      amount: parts.amount && row.scaled.approximate ? `≈ ${parts.amount}` : parts.amount,
      name: parts.name,
      notes: parts.notes,
      groupLabel: row.groupLabel,
    };
  });

  const nutrition = options.macros
    ? computeNutrition(options.nutritionInputs, recipe.servingsBase)
    : null;
  const total = (recipe.prepMin ?? 0) + (recipe.cookMin ?? 0) + (recipe.restMin ?? 0);
  return {
    title: options.titles?.title ?? recipe.title,
    otherTitle: options.titles?.otherTitle ?? null,
    servings: options.servings,
    servingSize: recipe.servingSize,
    totalMin: total > 0 ? total : null,
    origin: options.origin ? options.originName : null,
    author: options.author ?? null,
    alsoKnownAs: options.alsoKnownAs ? options.alsoKnownAsNames : [],
    diets: options.diets,
    macros:
      nutrition && nutrition.withData > 0
        ? {
            kcal: nutrition.perPortion.kcal,
            proteinG: nutrition.perPortion.proteinG,
            carbsG: nutrition.perPortion.carbsG,
            fatG: nutrition.perPortion.fatG,
          }
        : null,
    lines,
    steps: detail.steps.map((step) => ({
      text: step.text,
      temperatureC: step.temperatureC,
      durationSec: step.durationSec,
    })),
    tip: recipe.notes?.trim() ? recipe.notes.trim() : null,
    goodToKnow: options.goodToKnow ? recipe.goodToKnow?.trim() || null : null,
    source: recipe.sourceAttribution?.trim() ? recipe.sourceAttribution.trim() : null,
  };
}
