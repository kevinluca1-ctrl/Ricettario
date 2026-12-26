// Turns the AI's ingredient suggestions into form rows for the recipe form. Pure: the
// dialog asks the function, this file drops what the recipe already has and places the
// names in the app's ingredient library with the same code the import uses.
import { applyAnswers, emptyAnswers } from '@/features/import/applyAnswers';
import { parseDraft } from '@/features/import/draft';
import type { SuggestedIngredient } from '@/features/import/ai/ingredients';
import { mapDraft, type Catalog } from '@/features/import/mapDraft';
import { normalizeName } from '@/features/suggestions/match';
import type { Language } from '@/i18n/languages';

import { toFormValues, type IngredientFormItem } from './form';

export type IngredientProposal = {
  row: IngredientFormItem;
  /** Where the amount comes from; an estimate is shown as such until the user edits it. */
  basis: SuggestedIngredient['amountBasis'];
};

/** "Spaghetti" and "spaghetti, cooked" or "egg" and "eggs" count as the same ingredient. */
function sameFood(a: string, b: string): boolean {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 3 && (long === `${short}s` || long.startsWith(`${short} `));
}

/** The suggestions the recipe does not have yet, each food once. */
export function withoutExisting(
  lines: readonly SuggestedIngredient[],
  existingNames: readonly string[],
): SuggestedIngredient[] {
  const taken = [...existingNames];
  const kept: SuggestedIngredient[] = [];
  for (const line of lines) {
    if (taken.some((name) => sameFood(name, line.name))) continue;
    taken.push(line.name);
    kept.push(line);
  }
  return kept;
}

/** Form rows for the suggested lines, placed in the library; order and count are kept. */
export function proposalsFromSuggestion(
  lines: readonly SuggestedIngredient[],
  options: {
    title: string;
    /** Language of the names. */
    language: Language;
    /** Language the form's numbers are typed in. */
    appLanguage: Language;
    catalog: Catalog;
  },
): IngredientProposal[] {
  if (lines.length === 0) return [];
  const parsed = parseDraft({
    title: { value: options.title, confidence: 'high' },
    language: options.language,
    ingredients: lines.map((line) => ({
      rawText: line.rawText,
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      unitText: line.unitText,
      preparation: line.preparation,
      optional: line.optional,
      confidence: line.amountBasis === 'steps' ? 'high' : 'medium',
    })),
    source: { kind: 'text', name: 'AI suggestion' },
  });
  if (!parsed.ok) return [];
  const mapped = mapDraft(parsed.draft, options.catalog);
  const input = applyAnswers(mapped, emptyAnswers(mapped.questions));
  const rows = toFormValues(input, options.appLanguage).ingredients;
  const items = rows.filter((row): row is IngredientFormItem => row.kind === 'ingredient');
  if (items.length !== lines.length) return [];
  return items.map((row, index) => ({ row, basis: lines[index]?.amountBasis ?? 'estimate' }));
}
