// What an import becomes (docs/adr/0028): a new recipe, a variant of a recipe or a translation
// of one. Every source works for all three. The target travels in the address of the screens
// that take part (import, empty form, dish from a photo). Pure.
import { VARIANT_TYPES, type VariantType } from '@/db/schema/types';
import { isLanguage, SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';

export const TARGET_KINDS = ['recipe', 'variant', 'translation'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

export type ImportTarget =
  | { kind: 'recipe' }
  /** `of` is the recipe it is made from: an original or a variant. */
  | { kind: 'variant'; of: string; variantType: VariantType; summary: string }
  | { kind: 'translation'; of: string; to: Language };

export type TargetParams = {
  target?: string;
  of?: string;
  variantType?: string;
  summary?: string;
  to?: string;
};

export const NEW_RECIPE: ImportTarget = { kind: 'recipe' };

export function targetParams(target: ImportTarget): TargetParams {
  if (target.kind === 'recipe') return {};
  const { kind, ...rest } = target;
  return { target: kind, ...rest };
}

/** Anything incomplete, or for a recipe that is gone, is a new recipe. */
export function targetFrom(
  params: TargetParams,
  exists: (recipeId: string) => boolean,
): ImportTarget {
  const { target, of, variantType, summary = '', to } = params;
  if (!of || !exists(of)) return NEW_RECIPE;
  if (target === 'variant') {
    const type = VARIANT_TYPES.find((item) => item === variantType) ?? 'personal';
    return { kind: 'variant', of, variantType: type, summary };
  }
  if (target === 'translation' && isLanguage(to)) return { kind: 'translation', of, to };
  return NEW_RECIPE;
}

/** The link to the original, for createRecipe. */
export function variantLink(target: ImportTarget) {
  return target.kind === 'variant'
    ? {
        parentRecipeId: target.of,
        variantType: target.variantType,
        variantSummary: target.summary.trim() || null,
      }
    : {};
}

/** The languages a recipe can be translated into, the wanted one first. */
export function translationLanguages(
  original: string | null | undefined,
  preferred: Language,
): Language[] {
  return SUPPORTED_LANGUAGES.filter((language) => language !== original).sort(
    (a, b) => Number(b === preferred) - Number(a === preferred),
  );
}
