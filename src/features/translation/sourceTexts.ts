// A translation taken from a source (docs/adr/0028): the same recipe in another language, read
// by the import, laid beside the original. Only pairs that surely belong together are taken; the
// rest stays empty for the AI or the user. Pure, apart from the hand-over store below.
import type { RecipeDetail } from '@/db/repositories/recipes';
import type { RecipeInput } from '@/features/recipes/schema';
import type { Language } from '@/i18n/languages';
import { tidyText } from '@/lib/tidyText';

/** The numbers in a text, whatever their order and decimal sign: "1,5 l" is "1.5 l". */
function numbersIn(text: string): string {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .map((number) => String(Number(number.replace(',', '.'))))
    .sort()
    .join(' ');
}

type Line = { ingredientId: string | null };

/** Lines of the same food; what is left over is paired in order when both sides have as many. */
function pairLines<A extends Line, B extends Line>(
  original: readonly A[],
  source: readonly B[],
): [A, B][] {
  const pairs: [A, B][] = [];
  const free = new Set(source);
  const left: A[] = [];
  for (const line of original) {
    const match = line.ingredientId
      ? [...free].find((other) => other.ingredientId === line.ingredientId)
      : undefined;
    if (match) {
      free.delete(match);
      pairs.push([line, match]);
    } else {
      left.push(line);
    }
  }
  const rest = [...free];
  // Two known foods that differ are never the same line.
  if (left.length === rest.length) {
    left.forEach((line, index) => {
      const other = rest[index];
      if (other && !(line.ingredientId && other.ingredientId)) pairs.push([line, other]);
    });
  }
  return pairs;
}

/** Texts of the original with their words in the source. */
export function textsFromSource(
  detail: RecipeDetail,
  source: Pick<
    RecipeInput,
    | 'title'
    | 'description'
    | 'yieldNote'
    | 'servingSize'
    | 'notes'
    | 'goodToKnow'
    | 'ingredients'
    | 'steps'
  >,
): Record<string, string> {
  const texts: Record<string, string> = {};
  const add = (original: string | null, translated: string | null) => {
    if (!original?.trim() || !translated?.trim() || original in texts) return;
    texts[original] = tidyText(translated);
  };
  const { recipe } = detail;
  add(recipe.title, source.title);
  add(recipe.description, source.description);
  add(recipe.yieldNote, source.yieldNote);
  add(recipe.servingSize, source.servingSize);
  add(recipe.notes, source.notes);
  add(recipe.goodToKnow, source.goodToKnow);
  for (const [line, other] of pairLines(detail.ingredients, source.ingredients)) {
    add(line.rawText, other.rawText);
    add(line.preparation, other.preparation);
    add(line.groupLabel, other.groupLabel);
  }
  // Steps have no names to go by: as many on both sides, and the same numbers in a pair.
  if (detail.steps.length === source.steps.length) {
    detail.steps.forEach((step, index) => {
      const other = source.steps[index];
      if (other && numbersIn(step.text) === numbersIn(other.text)) add(step.text, other.text);
    });
  }
  return texts;
}

/**
 * The source's words win over the AI's, and so do the names of the ingredient list, but neither
 * over what the user wrote or corrected.
 */
export function startValues(
  known: Readonly<Record<string, string>>,
  saved: { texts: Readonly<Record<string, string>>; fromAi: boolean } | null,
  source: Readonly<Record<string, string>>,
): Record<string, string> {
  return saved && !saved.fromAi
    ? { ...known, ...source, ...saved.texts }
    : { ...saved?.texts, ...known, ...source };
}

// ---- Hand-over from the import to the translation screen ----

type Pending = { recipeId: string; to: Language; texts: Record<string, string> };
let pending: Pending | null = null;

export function setPendingTranslation(item: Pending): void {
  pending = item;
}

export function pendingTranslation(recipeId: string, to: Language): Record<string, string> | null {
  return pending?.recipeId === recipeId && pending.to === to ? pending.texts : null;
}

export function clearPendingTranslation(): void {
  pending = null;
}
