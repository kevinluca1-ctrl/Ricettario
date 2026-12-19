// GENERATED from src/features/import/ai/structured.ts by scripts/sync-functions.mjs. Do not edit here.
// One way to ask the model for a JSON object and check it with a Zod schema, with one retry
// that tells the model what was wrong. Used by every AI mode after the recipe reader.
// Shared with the Edge Function like extract.ts (zod and relative imports only).
import type { z } from 'zod';

import { MODEL, type CallModel, type ContentBlock, type ModelMessage } from './extract.ts';

export type StructuredResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: 'refused' | 'invalid' | 'model_error' };

/** The first {...} in an answer, parsed; undefined when there is none. */
export function objectFromAnswer(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/**
 * Asks once, checks the answer, asks again with the problem if it did not fit. A model that
 * answers `{"<refuseKey>": true}` is a refusal ("this is not a dish"), not an error.
 * Never throws.
 */
export async function askStructured<S extends z.ZodType>(options: {
  system: string;
  user: string | ContentBlock[];
  schema: S;
  refuseKey?: string;
  /** Extra rules the schema cannot say; a returned text is the problem told to the model. */
  check?: (data: z.output<S>) => string | null;
  callModel: CallModel;
}): Promise<StructuredResult<z.output<S>>> {
  const { system, schema, refuseKey, check, callModel } = options;
  const messages: ModelMessage[] = [{ role: 'user', content: options.user }];
  for (let attempt = 0; attempt < 2; attempt++) {
    let answer: string;
    try {
      answer = await callModel(system, messages);
    } catch {
      return { ok: false, reason: 'model_error' };
    }
    const json = objectFromAnswer(answer);
    if (refuseKey && typeof json === 'object' && json !== null && refuseKey in json) {
      return { ok: false, reason: 'refused' };
    }
    const parsed = schema.safeParse(json);
    const extra = parsed.success ? (check?.(parsed.data) ?? null) : null;
    if (parsed.success && extra === null) return { ok: true, data: parsed.data, model: MODEL };
    let problem: string;
    if (extra !== null) problem = extra;
    else if (json === undefined) problem = 'The answer was not a JSON object.';
    else if (!parsed.success) {
      problem = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('\n');
    } else problem = 'The answer was not valid.';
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
