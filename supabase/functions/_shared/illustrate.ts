// GENERATED from src/features/import/ai/illustrate.ts by scripts/sync-functions.mjs. Do not edit here.
// One drawing for one recipe step (docs/adr/0011). A draft: the app shows it and keeps it
// only on a tap, always labelled "Drawn by AI". The prompt is built from fixed parts, so a
// step's text can never change the style or ask for something else. Shared with the function.
import { z } from 'zod';

import { CLOUDFLARE_IMAGE_MODEL, IMAGE_STYLE, ProviderError } from './providers.ts';

export const ILLUSTRATE_PROMPT_VERSION = 'illustrate-1';

export const illustrateRequestSchema = z.object({
  mode: z.literal('illustrate'),
  title: z.string().trim().min(1).max(120),
  step: z.string().trim().min(3).max(600),
});
export type IllustrateRequest = z.output<typeof illustrateRequestSchema>;

export const illustrationSchema = z.object({
  image: z.object({
    mediaType: z.literal('image/jpeg'),
    data: z.string().min(100),
  }),
  promptVersion: z.string(),
  model: z.string(),
});
export type Illustration = z.output<typeof illustrationSchema>;

/** Letters, digits and basic punctuation only; control characters and markup are dropped. */
function clean(text: string, max: number): string {
  return text
    .replace(/[^\p{L}\p{N}\s.,;:'()%-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function illustrationPrompt(request: Pick<IllustrateRequest, 'title' | 'step'>): string {
  return `${IMAGE_STYLE}. Dish: ${clean(request.title, 120)}. Step: ${clean(request.step, 400)}`;
}

export type GenerateImage = (prompt: string) => Promise<string>;

export type IllustrateResult =
  { ok: true; illustration: Illustration } | { ok: false; reason: 'model_error' };

export async function illustrateStep(
  request: Pick<IllustrateRequest, 'title' | 'step'>,
  generate: GenerateImage,
): Promise<IllustrateResult> {
  try {
    const data = await generate(illustrationPrompt(request));
    const parsed = illustrationSchema.safeParse({
      image: { mediaType: 'image/jpeg', data },
      promptVersion: ILLUSTRATE_PROMPT_VERSION,
      model: CLOUDFLARE_IMAGE_MODEL,
    });
    return parsed.success
      ? { ok: true, illustration: parsed.data }
      : { ok: false, reason: 'model_error' };
  } catch (error) {
    // The caller tells an exhausted free allowance ("used up for now") from a broken answer.
    if (error instanceof ProviderError && error.kind === 'exhausted') throw error;
    return { ok: false, reason: 'model_error' };
  }
}
