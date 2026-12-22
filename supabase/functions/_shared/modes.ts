// GENERATED from src/features/import/ai/modes.ts by scripts/sync-functions.mjs. Do not edit here.
// The AI modes of the Edge Function after the recipe reader, one handler each. Pure apart
// from the model call, so the function stays a thin switch and every mode is tested here.
// Shared with the function (zod and relative imports only).
import type { CallModel } from './extract.ts';
import { enrichRecipe, enrichRequestSchema } from './enrich.ts';
import { ingredientsRequestSchema, suggestIngredients } from './ingredients.ts';
import { recognizeDish, recognizeRequestSchema } from './recognize.ts';
import { inventoryRequestSchema, recognizeInventory } from './inventory.ts';
import { ideasRequestSchema, suggestIdeas } from './ideas.ts';
import { composeRecipe, composeRequestSchema } from './compose.ts';
import { dictateRecipe, dictateRecipeRequestSchema } from './dictateRecipe.ts';
import { dictateStock, dictateStockRequestSchema } from './dictateStock.ts';
import { learnRequestSchema, writeLearnCard } from './learn.ts';
import { readReceipt, receiptRequestSchema } from './receipt.ts';
import { familyRequestSchema, suggestFamily } from './family.ts';
import { proposeVariant, variantRequestSchema } from './variant.ts';
import { optimizeMethod, optimizeRequestSchema } from './optimize.ts';

export type ModeAnswer = { status: number; body: unknown };

const bad: ModeAnswer = { status: 400, body: { error: 'bad_request' } };

function failed(
  reason:
    | 'invalid'
    | 'model_error'
    | 'not_a_recipe'
    | 'not_a_dish'
    | 'not_a_receipt'
    | 'nothing_seen'
    | 'not_known',
): ModeAnswer {
  return { status: reason === 'model_error' ? 502 : 422, body: { error: reason } };
}

/** Null when the body names no mode handled here. */
export async function handleMode(
  body: { mode?: unknown } & Record<string, unknown>,
  callModel: CallModel,
): Promise<ModeAnswer | null> {
  if (body.mode === 'enrich') {
    const request = enrichRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await enrichRecipe(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: {
        enrichment: result.enrichment,
        promptVersion: result.promptVersion,
        model: result.model,
      },
    };
  }
  if (body.mode === 'ingredients') {
    const request = ingredientsRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await suggestIngredients(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: {
        suggestion: result.suggestion,
        promptVersion: result.promptVersion,
        model: result.model,
      },
    };
  }
  if (body.mode === 'optimize') {
    const request = optimizeRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await optimizeMethod(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { method: result.method, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'variant') {
    const request = variantRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await proposeVariant(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { proposal: result.proposal, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'family') {
    const request = familyRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await suggestFamily(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { family: result.family, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'recognize') {
    const request = recognizeRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await recognizeDish(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: {
        recognition: result.recognition,
        promptVersion: result.promptVersion,
        model: result.model,
      },
    };
  }
  if (body.mode === 'receipt') {
    const request = receiptRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await readReceipt(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { receipt: result.receipt, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'ideas') {
    const request = ideasRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await suggestIdeas(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { ideas: result.ideas, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'compose') {
    const request = composeRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await composeRecipe(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { recipe: result.recipe, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'dictate_recipe') {
    const request = dictateRecipeRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await dictateRecipe(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { recipe: result.recipe, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'dictate_stock') {
    const request = dictateStockRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await dictateStock(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { stock: result.stock, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'learn') {
    const request = learnRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await writeLearnCard(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: { card: result.card, promptVersion: result.promptVersion, model: result.model },
    };
  }
  if (body.mode === 'inventory') {
    const request = inventoryRequestSchema.safeParse(body);
    if (!request.success) return bad;
    const result = await recognizeInventory(request.data, callModel);
    if (!result.ok) return failed(result.reason);
    return {
      status: 200,
      body: {
        inventory: result.inventory,
        promptVersion: result.promptVersion,
        model: result.model,
      },
    };
  }
  return null;
}
