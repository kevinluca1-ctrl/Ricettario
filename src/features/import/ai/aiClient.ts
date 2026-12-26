// The phone's side of the AI reader: sends text to the Edge Function and checks the answer.
// The function needs a signed-in user; the key for the model lives only in its secrets.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { getSupabase } from '@/features/account/supabaseClient';

import { draftEnvelopeSchema, type DraftEnvelope } from '../draft';
import { enrichmentSchema, type Enrichment } from './enrich';
import { illustrationSchema, type Illustration } from './illustrate';
import { ingredientSuggestionSchema, type IngredientSuggestion } from './ingredients';
import { optimizedMethodSchema, type OptimizedMethod } from './optimize';
import { recognitionSchema, type Recognition } from './recognize';
import { ideasSchema, type Ideas } from './ideas';
import {
  dictatedRecipeSchema,
  type DictatedRecipe,
  type DictateRecipeRequest,
} from './dictateRecipe';
import { dictatedStockSchema, type DictatedStock, type DictateStockRequest } from './dictateStock';
import { composedSchema, type Composed, type ComposeRequest } from './compose';
import { learnSchema, type LearnSubject, type LearnText } from './learn';
import { inventorySchema, type SeenInventory } from './inventory';
import { receiptSchema, type Receipt } from './receipt';
import { familySuggestionSchema, type FamilySuggestion } from './family';
import { variantProposalSchema, type VariantProposal } from './variant';
import {
  feedbackPreviewSchema,
  type FeedbackPreview,
  type FeedbackRequest,
  type FeedbackSend,
} from './feedback';
import type { ExtractFile } from './extract';
import type { TranslateInput } from './translate';

export const AI_FUNCTION = 'ai-extract-recipe';

export type AiError =
  /** No project in this build, or the function is not deployed. */
  | 'ai_unavailable'
  | 'ai_sign_in'
  /** Signed in, but the owner has not opened the AI for this account (docs/adr/0033). */
  | 'ai_no_access'
  | 'ai_not_a_recipe'
  | 'ai_not_a_dish'
  | 'ai_not_a_receipt'
  /** No food in the photos of a shelf. */
  | 'ai_nothing_seen'
  /** Every image for a step had letters or numbers in it, so none is shown. */
  | 'ai_writing'
  /** The AI does not know the dish, place or theme. */
  | 'ai_not_known'
  /** The model answered twice without a usable recipe. */
  | 'ai_invalid'
  | 'ai_busy'
  /** The user's own spending limit is used up for now. */
  | 'ai_limit'
  /** The files are over the size or page limit. */
  | 'ai_too_large'
  | 'ai_offline';

export type AiResult = { ok: true; envelope: DraftEnvelope } | { ok: false; error: AiError };

export type AiInput = { text: string; url: string | null; uiLanguage: 'de' | 'en' | 'it' };

type FunctionError = { context?: { status?: number; json?: () => Promise<unknown> } };

/** What a failed call means for the user. Exported for tests. */
export async function aiErrorFrom(error: FunctionError): Promise<AiError> {
  const status = error.context?.status;
  if (status === undefined) return 'ai_offline';
  if (status === 401) return 'ai_sign_in';
  if (status === 403) return 'ai_no_access';
  // The app only sends requests that fit the schema: a 400 means the function on the server is
  // older than the app and does not know the mode yet.
  if (status === 404 || status === 400) return 'ai_unavailable';
  if (status === 413) return 'ai_too_large';
  if (status === 429) return 'ai_limit';
  if (status === 422) {
    const body = (await error.context?.json?.().catch(() => null)) as { error?: string } | null;
    if (body?.error === 'not_a_recipe') return 'ai_not_a_recipe';
    if (body?.error === 'not_a_receipt') return 'ai_not_a_receipt';
    if (body?.error === 'not_known') return 'ai_not_known';
    if (body?.error === 'writing') return 'ai_writing';
    if (body?.error === 'nothing_seen') return 'ai_nothing_seen';
    return body?.error === 'not_a_dish' ? 'ai_not_a_dish' : 'ai_invalid';
  }
  return 'ai_busy';
}

async function readerCall(
  body: Record<string, unknown>,
  client: SupabaseClient | null,
): Promise<AiResult> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, { body });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = draftEnvelopeSchema.safeParse(data);
    if (!parsed.success) return { ok: false, error: 'ai_invalid' };
    return { ok: true, envelope: parsed.data };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}

/** Reads a recipe from text with the AI. Never throws; the draft still needs the user's check. */
export function readWithAi(
  input: AiInput,
  client: SupabaseClient | null = getSupabase(),
): Promise<AiResult> {
  return readerCall(input, client);
}

/**
 * Reads a recipe from scans (pages in order), a PDF or a Word file. Never throws; the draft
 * still needs the user's check against the original pages.
 */
export function readFilesWithAi(
  input: { files: ExtractFile[]; uiLanguage: AiInput['uiLanguage'] },
  client: SupabaseClient | null = getSupabase(),
): Promise<AiResult> {
  return readerCall(input, client);
}

export type TranslateAiResult = { ok: true; texts: string[] } | { ok: false; error: AiError };

const translationSchema = z.object({ texts: z.array(z.string()) });

/**
 * Translates recipe texts with the AI. The function checks that every number is unchanged;
 * here only the count is checked again. Never throws; the result is a draft for the user.
 */
export async function translateWithAi(
  input: TranslateInput,
  client: SupabaseClient | null = getSupabase(),
): Promise<TranslateAiResult> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, {
      body: { mode: 'translate', ...input },
    });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = translationSchema.safeParse(data);
    if (!parsed.success || parsed.data.texts.length !== input.texts.length) {
      return { ok: false, error: 'ai_invalid' };
    }
    return { ok: true, texts: parsed.data.texts };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}

export type CallResult<T> = { ok: true; data: T } | { ok: false; error: AiError };

/**
 * One call to a structured mode of the function: `body` carries the mode, `schema` checks
 * the answer. Never throws; a bad answer is `ai_invalid`.
 */
export async function callMode<S extends z.ZodType>(
  body: Record<string, unknown>,
  schema: S,
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<z.output<S>>> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, { body });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = schema.safeParse(data);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: 'ai_invalid' };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}

const enrichAnswerSchema = z.object({ enrichment: enrichmentSchema });

export type EnrichInput = {
  title: string;
  area: string | null;
  category: string | null;
  tags: string[];
  ingredients: string[];
  instructions: string;
  uiLanguage: 'de' | 'en' | 'it';
  catalog: { themes: string[]; tags: string[]; cuisines: string[]; courses: string[] };
};

/** Asks the AI to fill the empty fields of a recipe from an open database. Never throws. */
export async function enrichWithAi(
  input: EnrichInput,
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Enrichment>> {
  const result = await callMode({ mode: 'enrich', ...input }, enrichAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.enrichment } : result;
}

const optimizeAnswerSchema = z.object({ method: optimizedMethodSchema });

/** Asks the AI to suggest a better method. The caller shows it step by step; never throws. */
export async function optimizeWithAi(
  input: {
    title: string;
    ingredients: string[];
    steps: { text: string; temperatureC: number | null; durationMin: number | null }[];
    uiLanguage: 'de' | 'en' | 'it';
    /** Language of the reasons; what goes into the recipe is in `uiLanguage`. */
    reasonLanguage?: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<OptimizedMethod>> {
  const result = await callMode({ mode: 'optimize', ...input }, optimizeAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.method } : result;
}

const variantAnswerSchema = z.object({ proposal: variantProposalSchema });

/** Asks the AI which lines to change for a diet. The app rechecks the result itself. */
export async function proposeVariantWithAi(
  input: {
    title: string;
    servings: number;
    ingredients: { index: number; text: string }[];
    diet: {
      name: string;
      excludedFlags: string[];
      thresholds: Record<string, { max?: number; min?: number }>;
    };
    feedback: string;
    uiLanguage: 'de' | 'en' | 'it';
    /** Language of the reasons; what goes into the recipe is in `uiLanguage`. */
    reasonLanguage?: 'de' | 'en' | 'it';
    catalog: string[];
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<VariantProposal>> {
  const result = await callMode({ mode: 'variant', ...input }, variantAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.proposal } : result;
}

const familyAnswerSchema = z.object({ family: familySuggestionSchema });

/** Asks the AI which dish family a recipe belongs to. Only dish facts are sent. */
export async function suggestFamilyWithAi(
  input: {
    title: string;
    localDishName: string | null;
    cuisine: string | null;
    ingredients: string[];
    knownFamilies: string[];
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<FamilySuggestion>> {
  const result = await callMode({ mode: 'family', ...input }, familyAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.family } : result;
}

const recognizeAnswerSchema = z.object({ recognition: recognitionSchema });

/** Asks the AI what dish a photo shows. The photo leaves the phone only for this call. */
export async function recognizeDishWithAi(
  input: { image: { mediaType: 'image/jpeg'; data: string }; uiLanguage: 'de' | 'en' | 'it' },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Recognition>> {
  const result = await callMode({ mode: 'recognize', ...input }, recognizeAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.recognition } : result;
}

/** Asks for one drawing of one step. A draft: the caller keeps it only on a tap. Never throws. */
export function illustrateWithAi(
  input: { title: string; step: string },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Illustration>> {
  return callMode({ mode: 'illustrate', ...input }, illustrationSchema, client);
}

const ingredientsAnswerSchema = z.object({ suggestion: ingredientSuggestionSchema });

/** Asks for ingredients the recipe is missing. Suggestions only; the user ticks what to add. */
export async function suggestIngredientsWithAi(
  input: {
    title: string;
    servings: number | null;
    steps: string[];
    existing: string[];
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<IngredientSuggestion>> {
  const result = await callMode({ mode: 'ingredients', ...input }, ingredientsAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.suggestion } : result;
}

const receiptAnswerSchema = z.object({ receipt: receiptSchema });

/**
 * Asks the AI to copy a receipt from one to three photos. The photos leave the phone only for
 * this call. The result is a draft: the app checks it against the printed total and the user
 * confirms every line.
 */
export async function readReceiptWithAi(
  input: {
    images: { mediaType: 'image/jpeg'; data: string }[];
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Receipt>> {
  const result = await callMode({ mode: 'receipt', ...input }, receiptAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.receipt } : result;
}

const inventoryAnswerSchema = z.object({ inventory: inventorySchema });

/** Asks the AI which foods it sees on one to three photos of a shelf. A draft, never saved as is. */
export async function readInventoryWithAi(
  input: {
    images: { mediaType: 'image/jpeg'; data: string }[];
    place: 'fridge' | 'freezer' | 'pantry' | 'spices';
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<SeenInventory>> {
  const result = await callMode({ mode: 'inventory', ...input }, inventoryAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.inventory } : result;
}

/** Asks for dishes that fit the foods at home. Only names are sent, no amounts. */
export async function suggestIdeasWithAi(
  input: {
    foods: string[];
    diets: string[];
    without: string[];
    known: string[];
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Ideas['ideas']>> {
  const result = await callMode({ mode: 'ideas', ...input }, ideasSchema, client);
  return result.ok ? { ok: true, data: result.data.ideas } : result;
}

const learnAnswerSchema = z.object({ card: learnSchema });

/** Asks for a short text about a dish, place or theme. A draft the user checks. */
export async function writeLearnCardWithAi(
  input: {
    subject: LearnSubject;
    name: string;
    context: string;
    uiLanguage: 'de' | 'en' | 'it';
  },
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<LearnText>> {
  const result = await callMode({ mode: 'learn', ...input }, learnAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.card } : result;
}

const composeAnswerSchema = z.object({ recipe: composedSchema });

/**
 * Asks the AI to write a complete recipe for a dish, or the missing parts of one (`given`).
 * A draft: the caller shows it for review and never saves it by itself. Never throws.
 */
export async function composeWithAi(
  input: ComposeRequest,
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<Composed>> {
  const result = await callMode({ mode: 'compose', ...input }, composeAnswerSchema, client);
  return result.ok ? { ok: true, data: result.data.recipe } : result;
}

const dictateStockAnswerSchema = z.object({ stock: dictatedStockSchema });

/** Sorts a spoken inventory into foods. The app checks every value against the words. */
export async function dictateStockWithAi(
  input: DictateStockRequest,
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<DictatedStock>> {
  const result = await callMode(
    { mode: 'dictate_stock', ...input },
    dictateStockAnswerSchema,
    client,
  );
  return result.ok ? { ok: true, data: result.data.stock } : result;
}

const dictateRecipeAnswerSchema = z.object({ recipe: dictatedRecipeSchema });

/** Writes a spoken recipe down, with quotes for what was said and none for what was added. */
export async function dictateRecipeWithAi(
  input: DictateRecipeRequest,
  client: SupabaseClient | null = getSupabase(),
): Promise<CallResult<DictatedRecipe>> {
  const result = await callMode(
    { mode: 'dictate_recipe', ...input },
    dictateRecipeAnswerSchema,
    client,
  );
  return result.ok ? { ok: true, data: result.data.recipe } : result;
}

/** What feedback would look like in public, for the person to read first. Never throws. */
export async function previewFeedbackWithAi(
  request: FeedbackRequest,
  client: SupabaseClient | null = getSupabase(),
): Promise<{ ok: true; preview: FeedbackPreview } | { ok: false; error: AiError }> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, {
      body: { mode: 'feedback', ...request },
    });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = z.object({ preview: feedbackPreviewSchema }).safeParse(data);
    if (!parsed.success) return { ok: false, error: 'ai_invalid' };
    return { ok: true, preview: parsed.data.preview };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}

/** Sends confirmed feedback. May be tried again: the server knows it by its id. Never throws. */
export async function sendFeedbackToProject(
  send: FeedbackSend,
  client: SupabaseClient | null = getSupabase(),
): Promise<{ ok: true; number: number } | { ok: false; error: AiError }> {
  if (!client) return { ok: false, error: 'ai_unavailable' };
  try {
    const { data, error } = await client.functions.invoke(AI_FUNCTION, {
      body: { mode: 'feedback_send', ...send },
    });
    if (error) return { ok: false, error: await aiErrorFrom(error as FunctionError) };
    const parsed = z.object({ number: z.number().int().positive() }).safeParse(data);
    return parsed.success
      ? { ok: true, number: parsed.data.number }
      : { ok: false, error: 'ai_invalid' };
  } catch {
    return { ok: false, error: 'ai_offline' };
  }
}
