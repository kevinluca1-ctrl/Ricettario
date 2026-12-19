// GENERATED from src/features/import/ai/translate.ts by scripts/sync-functions.mjs. Do not edit here.
// The AI translator (docs/PLAN.md 6.2): turns recipe texts into the user's language. It
// translates words only. Every number in a text must come back unchanged, checked here, so
// the model can never change an amount, a time or a temperature. Shared with the Edge
// Function like extract.ts: no network or platform code.
import { MODEL, type CallModel, type ModelMessage } from './extract.ts';

export const TRANSLATE_PROMPT_VERSION = 'translate-1';
export const MAX_TRANSLATE_TEXTS = 300;
export const MAX_TRANSLATE_CHARS = 40000;

const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;

export type TranslateInput = { texts: string[]; to: 'de' | 'en' | 'it' };

export type TranslateResult =
  | { ok: true; texts: string[]; promptVersion: string; model: string }
  | { ok: false; reason: 'invalid' | 'model_error' };

export function translateSystemPrompt(to: TranslateInput['to']): string {
  return `You translate recipe texts into ${LANGUAGE_NAMES[to]}. You receive a JSON array of strings (ingredient names, preparations, steps, notes, titles). Reply with a JSON array of strings only: the same number of items, in the same order, each item the translation of the item at the same position.

Rules:
- Translate the words only. Keep every number exactly as written (amounts, minutes, temperatures, step numbers); never convert units or recompute anything.
- Keep the meaning and the cooking terms natural for a home cook. Do not add, remove, merge or split items.
- If an item is already in ${LANGUAGE_NAMES[to]}, or is a name that is not translated (a dish or brand name), return it unchanged.`;
}

/** Numbers in a text, with decimal comma and point read alike: "0,5" and "0.5" are the same. */
export function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((value) => value.replace(',', '.'));
}

function sameNumbers(a: string, b: string): boolean {
  const left = numbersIn(a).sort();
  const right = numbersIn(b).sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/** Checks a model answer against the texts it translates. */
export function checkTranslation(
  source: string[],
  answer: unknown,
): { ok: true; texts: string[] } | { ok: false; error: string } {
  if (!Array.isArray(answer) || answer.some((item) => typeof item !== 'string')) {
    return { ok: false, error: 'The answer was not a JSON array of strings.' };
  }
  if (answer.length !== source.length) {
    return {
      ok: false,
      error: `Expected ${source.length} items but got ${answer.length}.`,
    };
  }
  const texts = answer as string[];
  const empty = texts.findIndex(
    (text, index) => text.trim() === '' && source[index]?.trim() !== '',
  );
  if (empty >= 0) return { ok: false, error: `Item ${empty + 1} is empty.` };
  const changed = texts.findIndex((text, index) => !sameNumbers(source[index] ?? '', text));
  if (changed >= 0) {
    return { ok: false, error: `The numbers of item ${changed + 1} changed. Keep every number.` };
  }
  return { ok: true, texts: texts.map((text) => text.trim()) };
}

function arrayFromAnswer(answer: string): unknown {
  const start = answer.indexOf('[');
  const end = answer.lastIndexOf(']');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** Translates the texts; one retry that tells the model what was wrong. Never throws. */
export async function translateTexts(
  input: TranslateInput,
  callModel: CallModel,
): Promise<TranslateResult> {
  const total = input.texts.reduce((sum, text) => sum + text.length, 0);
  if (
    input.texts.length === 0 ||
    input.texts.length > MAX_TRANSLATE_TEXTS ||
    total > MAX_TRANSLATE_CHARS
  ) {
    return { ok: false, reason: 'invalid' };
  }
  const system = translateSystemPrompt(input.to);
  const messages: ModelMessage[] = [{ role: 'user', content: JSON.stringify(input.texts) }];
  for (let attempt = 0; attempt < 2; attempt++) {
    let answer: string;
    try {
      answer = await callModel(system, messages);
    } catch {
      return { ok: false, reason: 'model_error' };
    }
    const checked = checkTranslation(input.texts, arrayFromAnswer(answer));
    if (checked.ok) {
      return {
        ok: true,
        texts: checked.texts,
        promptVersion: TRANSLATE_PROMPT_VERSION,
        model: MODEL,
      };
    }
    messages.push(
      { role: 'assistant', content: answer },
      {
        role: 'user',
        content: `That answer was not valid: ${checked.error}\nReply again with the corrected JSON array only.`,
      },
    );
  }
  return { ok: false, reason: 'invalid' };
}
