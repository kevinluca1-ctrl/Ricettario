// What the user answered on the questions screen, applied to the mapped draft. Pure.
// An unanswered question changes nothing: the line stays as written, the suggested
// origin and themes are not added. Everything can still be edited on the review screen.
import { parseQuantity } from '@/features/recipes/format';
import { recipeInputSchema, type RecipeInput } from '@/features/recipes/schema';

import type { ImportQuestion, MappedDraft } from './mapDraft';

export type ImportAnswers = {
  /** Ingredient line index -> chosen ingredient id. */
  ingredients: Record<number, string>;
  /** Reader uncertainty id -> chosen option. */
  reader: Record<string, string>;
  /** As typed or tapped; empty keeps what the draft has. */
  servings: string;
  origin: boolean;
  themeIds: string[];
};

export function emptyAnswers(questions: readonly ImportQuestion[]): ImportAnswers {
  const reader: Record<string, string> = {};
  for (const question of questions) {
    if (question.kind === 'reader' && question.uncertainty.suggested) {
      reader[question.uncertainty.id] = question.uncertainty.suggested;
    }
  }
  return { ingredients: {}, reader, servings: '', origin: false, themeIds: [] };
}

/** Only questions with something to decide; a line no ingredient resembles is not one. */
export function questionsToAsk(questions: readonly ImportQuestion[]): ImportQuestion[] {
  return questions.filter((question) => {
    if (question.kind === 'ingredient') return question.candidates.length > 0;
    if (question.kind === 'origin') return question.placeId !== null;
    return true;
  });
}

const QUANTITY_FIELD = /^ingredients\.(\d+)\.quantity$/;

export function applyAnswers(mapped: MappedDraft, answers: ImportAnswers): RecipeInput {
  const ingredients = (mapped.recipe.ingredients ?? []).map((row, index) => {
    const chosen = answers.ingredients[index];
    return chosen ? { ...row, ingredientId: chosen } : row;
  });
  let servingsBase = mapped.recipe.servingsBase;
  let origins = mapped.recipe.origins ?? [];
  for (const question of mapped.questions) {
    if (question.kind === 'reader') {
      const answer = parseQuantity(answers.reader[question.uncertainty.id] ?? '');
      const match = QUANTITY_FIELD.exec(question.uncertainty.field);
      const row = match ? ingredients[Number(match[1])] : undefined;
      if (match && row && answer.ok && answer.value) {
        ingredients[Number(match[1])] = { ...row, quantity: answer.value };
      }
    } else if (question.kind === 'servings') {
      const answer = parseQuantity(answers.servings);
      if (answer.ok && answer.value) servingsBase = answer.value;
    } else if (question.kind === 'origin' && question.placeId && answers.origin) {
      origins = [{ placeId: question.placeId, role: 'primary' }];
    }
  }
  return recipeInputSchema.parse({
    ...mapped.recipe,
    servingsBase,
    ingredients,
    origins,
    themeIds: answers.themeIds,
  });
}
