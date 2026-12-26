// GENERATED from src/features/import/ai/extract.ts by scripts/sync-functions.mjs. Do not edit here.
// The AI reader's logic (docs/PLAN.md 6.2), kept free of network and platform code so it
// runs in Jest, on the phone and inside the Supabase Edge Function (Deno). The model only
// reads: it returns a draft, which is validated here and confirmed by the user in the app.
// It never produces final numbers (scaling, nutrition and costs stay pure functions).
import { z } from 'zod';

import { UNIT_CODES } from './units.ts';
import { parseDraft, type DraftRecipe, type DraftSource } from './draft.ts';

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export const PROMPT_VERSION = 'extract-5';
/** Prompt for scans and documents (images, PDF), see `systemPrompt`. */
export const FILES_PROMPT_VERSION = 'extract-6';
export const MODEL = 'claude-sonnet-5-5';
/** Longest text sent to the model; recipe pages are far shorter once markup is removed. */
export const MAX_INPUT_CHARS = 40000;
export const MAX_OUTPUT_TOKENS = 8000;

/** Most pages of one recipe (photos), and the size caps of the base64 text sent. */
export const MAX_FILES = 10;
export const MAX_FILE_CHARS = 7_000_000;
export const MAX_TOTAL_FILE_CHARS = 12_000_000;

const fileSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().min(1),
  }),
  z.object({ kind: z.literal('pdf'), data: z.string().min(1) }),
  z.object({ kind: z.literal('docx'), data: z.string().min(1) }),
]);

/** A scan or a document, its bytes as base64. */
export type ExtractFile = z.infer<typeof fileSchema>;

/** What the model can look at: scans and PDFs. */
export type ModelFile = Exclude<ExtractFile, { kind: 'docx' }>;

export type FilesProblem = 'bad_request' | 'too_many' | 'too_large';

/**
 * Checks the files of a request: photos of one recipe (up to 10 pages), or exactly one PDF,
 * or exactly one Word file; each and all together within the size caps.
 */
export function checkFiles(
  value: unknown,
): { ok: true; files: ExtractFile[] } | { ok: false; reason: FilesProblem } {
  const parsed = z.array(fileSchema).min(1).safeParse(value);
  if (!parsed.success) return { ok: false, reason: 'bad_request' };
  const files = parsed.data;
  const documents = files.filter((file) => file.kind !== 'image');
  if (documents.length > 0 && files.length > 1) return { ok: false, reason: 'bad_request' };
  if (files.length > MAX_FILES) return { ok: false, reason: 'too_many' };
  let total = 0;
  for (const file of files) {
    if (file.data.length > MAX_FILE_CHARS) return { ok: false, reason: 'too_large' };
    total += file.data.length;
  }
  if (total > MAX_TOTAL_FILE_CHARS) return { ok: false, reason: 'too_large' };
  return { ok: true, files };
}

/** What the draft's source is called: scans are `photo_text`. */
export function sourceKindOf(files: ExtractFile[] | undefined, url: string | null): DraftSource {
  const first = files?.[0];
  if (first) return first.kind === 'image' ? 'photo_text' : first.kind;
  return url ? 'url' : 'text';
}

export type ExtractInput = {
  /** Page or pasted text; may be empty when scans or a PDF carry the recipe. */
  text: string;
  /** Photos of one recipe in page order, or one PDF. A Word file is turned into `text` first. */
  files?: ModelFile[];
  /** Kind of the source; defaults from `files` and `url`. */
  kind?: DraftSource;
  /** Address of the page the text came from, for the source credit. */
  url: string | null;
  /** Language of the app, so questions to the user are asked in it. */
  uiLanguage: 'de' | 'en' | 'it';
};

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } };

export type ModelMessage = { role: 'user' | 'assistant'; content: string | ContentBlock[] };

/** One model call: system prompt and messages in, the answer text out. Throws on failure. */
export type CallModel = (system: string, messages: ModelMessage[]) => Promise<string>;

export type ExtractResult =
  | { ok: true; draft: DraftRecipe; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_recipe' | 'invalid' | 'model_error' };

export function systemPrompt(uiLanguage: ExtractInput['uiLanguage'], withFiles = false): string {
  return `You read a recipe from ${withFiles ? 'photos, a PDF or text' : 'text'} and return it as one JSON object. You only read: copy what the text says, never invent amounts, times or steps. Reply with the JSON object and nothing else.

If there is no recipe in it, reply with {"notARecipe": true}.

JSON shape (omit nothing; use null where the text does not say):
{
  "title": {"value": string, "confidence": "high"|"medium"|"low"},
  "description": string|null,
  "language": "de"|"en"|"it"|"other",   // language the recipe is written in
  "servings": {"value": number|null, "confidence": ...},
  "yieldNote": string|null,              // e.g. "1 loaf", when it is not people
  "servingSize": string|null,            // how much one serving is, only when the text says so, e.g. "4 cookies"
  "prepMin": integer|null, "cookMin": integer|null, "restMin": integer|null,
  "difficulty": "easy"|"medium"|"hard"|null,
  "cuisine": string|null, "course": string|null, "tags": string[],
  "ingredients": [{
    "rawText": string,                   // the line exactly as written
    "name": string,                      // the plain ingredient only, e.g. "Speck", "bacon", "Mehl Type 405"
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
  "source": {"name": string|null, "author": string|null},
  "uncertainties": [{"id": string, "field": string, "question": string, "options": string[], "suggested": string|null}]
}

Rules:
- confidence is "high" only when the text is clear; use "medium" or "low" for anything unclear, damaged or guessed.
- Every unclear value gets an entry in "uncertainties". Write its "question" in ${LANGUAGE_NAMES[uiLanguage]}.
- Keep the recipe's own language in titles, ingredients and steps. Do not translate.
- Ingredient "name" is the plain food as a dictionary would list it. Adjectives, size, freshness, cut and state go to "preparation", in the recipe's language: "durchwachsener Speck" gives name "Speck" and preparation "durchwachsen"; "streaky bacon" gives name "bacon" and preparation "streaky"; "frische große Eier" gives name "Eier" and preparation "frisch, groß". Keep a variant that is a different product in the name ("Pecorino Romano", "Gemüsezwiebel").
- "origin" is only a suggestion; use null when the text does not mention it. "tags" are words of the source, feasts and seasons included; [] when it names none.
- Never convert units or compute nutrition, prices or scaled amounts.${withFiles ? FILES_RULES : ''}`;
}

const FILES_RULES = `
- The pages or photos belong to ONE recipe, in the order given. A page may continue the one before (ingredients on the front, method on the back). Read all of them as one draft and do not repeat lines that appear twice.
- Handwriting: read carefully. Every word, amount or unit you are not sure of gets confidence "low" and an entry in "uncertainties" whose "suggested" is your best reading and whose "options" lists the other readings. Never guess silently.
- Keep crossed-out words out. Notes in the margin that belong to the recipe go to "notes".`;

function userMessage(input: ExtractInput): string | ContentBlock[] {
  const text = input.text.slice(0, MAX_INPUT_CHARS);
  const head = input.url ? `Source address: ${input.url}\n\n` : '';
  if (!input.files?.length) return `${head}Text:\n"""\n${text}\n"""`;
  const blocks: ContentBlock[] = [];
  input.files.forEach((file, index) => {
    if (input.files && input.files.length > 1) {
      blocks.push({ type: 'text', text: `Page ${index + 1} of ${input.files.length}:` });
    }
    blocks.push(
      file.kind === 'image'
        ? { type: 'image', source: { type: 'base64', media_type: file.mediaType, data: file.data } }
        : {
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data: file.data },
          },
    );
  });
  if (text.trim())
    blocks.push({ type: 'text', text: `${head}Additional text:\n"""\n${text}\n"""` });
  return blocks;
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
    source: {
      ...base,
      kind: input.kind ?? sourceKindOf(input.files, input.url),
      url: input.url,
      license: null,
    },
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
  const withFiles = (input.files?.length ?? 0) > 0;
  const system = systemPrompt(input.uiLanguage, withFiles);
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
      return {
        ok: true,
        draft: parsed.draft,
        promptVersion: withFiles ? FILES_PROMPT_VERSION : PROMPT_VERSION,
        model: MODEL,
      };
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
