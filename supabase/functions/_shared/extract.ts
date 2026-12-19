// GENERATED from src/features/import/ai/extract.ts by scripts/sync-functions.mjs. Do not edit here.
// The AI reader's logic (docs/PLAN.md 6.2), kept free of network and platform code so it
// runs in Jest, on the phone and inside the Supabase Edge Function (Deno). The model only
// reads: it returns a draft, which is validated here and confirmed by the user in the app.
// It never produces final numbers (scaling, nutrition and costs stay pure functions).
import { UNIT_CODES } from './units.ts';
import { parseDraft, type DraftRecipe } from './draft.ts';

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export const PROMPT_VERSION = 'extract-1';
export const MODEL = 'claude-sonnet-5-5';
/** Longest text sent to the model; recipe pages are far shorter once markup is removed. */
export const MAX_INPUT_CHARS = 40000;
export const MAX_OUTPUT_TOKENS = 6000;

export type ExtractInput = {
  text: string;
  /** Address of the page the text came from, for the source credit. */
  url: string | null;
  /** Language of the app, so questions to the user are asked in it. */
  uiLanguage: 'de' | 'en' | 'it';
};

export type ModelMessage = { role: 'user' | 'assistant'; content: string };

/** One model call: system prompt and messages in, the answer text out. Throws on failure. */
export type CallModel = (system: string, messages: ModelMessage[]) => Promise<string>;

export type ExtractResult =
  | { ok: true; draft: DraftRecipe; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_recipe' | 'invalid' | 'model_error' };

export function systemPrompt(uiLanguage: ExtractInput['uiLanguage']): string {
  return `You read a recipe from text and return it as one JSON object. You only read: copy what the text says, never invent amounts, times or steps. Reply with the JSON object and nothing else.

If the text contains no recipe, reply with {"notARecipe": true}.

JSON shape (omit nothing; use null where the text does not say):
{
  "title": {"value": string, "confidence": "high"|"medium"|"low"},
  "description": string|null,
  "language": "de"|"en"|"it"|"other",   // language the recipe is written in
  "servings": {"value": number|null, "confidence": ...},
  "yieldNote": string|null,              // e.g. "1 loaf", when it is not people
  "prepMin": integer|null, "cookMin": integer|null, "restMin": integer|null,
  "difficulty": "easy"|"medium"|"hard"|null,
  "cuisine": string|null, "course": string|null, "tags": string[],
  "ingredients": [{
    "rawText": string,                   // the line exactly as written
    "name": string,                      // ingredient only, e.g. "Mehl Type 405"
    "quantity": number|null,             // lower value of a range
    "unit": ${UNIT_CODES.map((code) => `"${code}"`).join('|')}|null,
    "unitText": string|null,             // unit as written when it is not in the list
    "preparation": string|null, "groupLabel": string|null,
    "optional": boolean, "confidence": ...
  }],
  "steps": [{"text": string, "durationMin": integer|null, "temperatureC": number|null, "confidence": ...}],
  "notes": string|null,
  "localDishName": string|null,
  "origin": {"placeName": string, "countryCode": "XX"|null, "confidence": ...}|null,
  "themes": string[],
  "source": {"name": string|null, "author": string|null},
  "uncertainties": [{"id": string, "field": string, "question": string, "options": string[], "suggested": string|null}]
}

Rules:
- confidence is "high" only when the text is clear; use "medium" or "low" for anything unclear, damaged or guessed.
- Every unclear value gets an entry in "uncertainties". Write its "question" in ${LANGUAGE_NAMES[uiLanguage]}.
- Keep the recipe's own language in titles, ingredients and steps. Do not translate.
- "origin" and "themes" are only suggestions; use null and [] when the text does not mention them.
- Never convert units or compute nutrition, prices or scaled amounts.`;
}

function userMessage(input: ExtractInput): string {
  const text = input.text.slice(0, MAX_INPUT_CHARS);
  return `${input.url ? `Source address: ${input.url}\n\n` : ''}Text:\n"""\n${text}\n"""`;
}

/** The first JSON object in a model answer, tolerating a code fence around it. */
export function jsonFromAnswer(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

function isNotARecipe(json: unknown): boolean {
  return typeof json === 'object' && json !== null && 'notARecipe' in json;
}

/** The address is the user's own input, so it is set here and not trusted from the model. */
function withSource(json: unknown, input: ExtractInput): unknown {
  if (typeof json !== 'object' || json === null) return json;
  const source = (json as { source?: unknown }).source;
  const base = typeof source === 'object' && source !== null ? source : {};
  return {
    ...json,
    source: { ...base, kind: input.url ? 'url' : 'text', url: input.url, license: null },
  };
}

/**
 * Reads the text with the model; one retry that tells the model what was wrong with its
 * first answer (6.2). Never throws.
 */
export async function extractRecipe(
  input: ExtractInput,
  callModel: CallModel,
): Promise<ExtractResult> {
  const system = systemPrompt(input.uiLanguage);
  const messages: ModelMessage[] = [{ role: 'user', content: userMessage(input) }];
  for (let attempt = 0; attempt < 2; attempt++) {
    let answer: string;
    try {
      answer = await callModel(system, messages);
    } catch {
      return { ok: false, reason: 'model_error' };
    }
    const json = jsonFromAnswer(answer);
    if (isNotARecipe(json)) return { ok: false, reason: 'not_a_recipe' };
    const parsed = json === undefined ? null : parseDraft(withSource(json, input));
    if (parsed?.ok) {
      return { ok: true, draft: parsed.draft, promptVersion: PROMPT_VERSION, model: MODEL };
    }
    const problem = parsed ? parsed.error : 'The answer was not a JSON object.';
    messages.push(
      { role: 'assistant', content: answer },
      {
        role: 'user',
        content: `That answer was not valid:\n${problem}\nReply again with the corrected JSON object only.`,
      },
    );
  }
  return { ok: false, reason: 'invalid' };
}
