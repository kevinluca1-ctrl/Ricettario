// GENERATED from src/features/import/ai/providers.ts by scripts/sync-functions.mjs. Do not edit here.
// Which service answers which kind of AI call (docs/adr/0010). Pure: no network, no secrets.
// The Edge Function holds the keys and does the fetching; this file only decides and
// translates. Shared with the function like extract.ts.
import type { ContentBlock, ModelMessage } from './extract.ts';
import type { UsageMode } from './quota.ts';

export type Provider = 'anthropic' | 'cloudflare';

/**
 * The only place that names a provider per mode. Free first (Cloudflare Workers AI); reading
 * photos, scans and PDFs stays on Anthropic until a comparison on real inputs says the free
 * model is good enough (docs/AUDIT.md, checks 21 to 23). `AI_PROVIDER_<MODE>` in the
 * function's secrets overrides one mode without a deploy of new code.
 */
export const DEFAULT_PROVIDER: Readonly<Record<UsageMode, Provider>> = {
  read: 'anthropic',
  read_files: 'anthropic',
  translate: 'cloudflare',
  dish: 'cloudflare',
  themealdb: 'cloudflare',
  enrich: 'cloudflare',
  recognize: 'cloudflare',
  optimize: 'cloudflare',
  variant: 'cloudflare',
  family: 'cloudflare',
  illustrate: 'cloudflare',
  ingredients: 'cloudflare',
  // A long receipt is dense small print: if the free model misreads it, set
  // AI_PROVIDER_RECEIPT=anthropic in the function's secrets.
  receipt: 'cloudflare',
  inventory: 'cloudflare',
  ideas: 'cloudflare',
  learn: 'cloudflare',
  // A whole recipe is the longest text the free model writes: if the drafts are not good
  // enough, set AI_PROVIDER_COMPOSE=anthropic in the function's secrets.
  compose: 'cloudflare',
};

export function providerFor(
  mode: UsageMode,
  secret: (name: string) => string | undefined,
): Provider {
  const override = secret(`AI_PROVIDER_${mode.toUpperCase()}`)?.trim().toLowerCase();
  return override === 'anthropic' || override === 'cloudflare' ? override : DEFAULT_PROVIDER[mode];
}

/** Text and vision model for every free mode: one model keeps the behaviour predictable. */
export const CLOUDFLARE_TEXT_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';
export const CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export class ProviderError extends Error {
  constructor(
    readonly kind: 'exhausted' | 'unsupported' | 'failed',
    message: string,
  ) {
    super(message);
  }
}

type ChatPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string | ChatPart[] };

function chatPart(block: ContentBlock): ChatPart {
  if (block.type === 'text') return { type: 'text', text: block.text };
  if (block.type === 'image') {
    return {
      type: 'image_url',
      image_url: { url: `data:${block.source.media_type};base64,${block.source.data}` },
    };
  }
  // The chat endpoint takes no PDF; those modes stay on Anthropic.
  throw new ProviderError('unsupported', 'document blocks need the paid provider');
}

/** The app's messages as OpenAI-style chat messages, system prompt first. */
export function toChatMessages(system: string, messages: readonly ModelMessage[]): ChatMessage[] {
  return [
    { role: 'system', content: system },
    ...messages.map((message): ChatMessage => ({
      role: message.role,
      content:
        typeof message.content === 'string' ? message.content : message.content.map(chatPart),
    })),
  ];
}

export function chatRequestBody(
  system: string,
  messages: readonly ModelMessage[],
  maxTokens: number,
) {
  return {
    model: CLOUDFLARE_TEXT_MODEL,
    messages: toChatMessages(system, messages),
    max_tokens: maxTokens,
    temperature: 0.2,
  };
}

/** The answer text of a chat completion, or throws a ProviderError. */
export function chatAnswerText(body: unknown): string {
  const choices = (body as { choices?: { message?: { content?: unknown } }[] } | null)?.choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string' && content.trim() !== '') return content;
  throw new ProviderError('failed', 'the answer had no text');
}

/**
 * Cloudflare answers 429 when the free daily allowance (10,000 Neurons) is used up or the
 * request rate is too high; both end in the same message in the app.
 */
export function providerFailure(status: number): ProviderError {
  return status === 429
    ? new ProviderError('exhausted', 'provider limit reached')
    : new ProviderError('failed', `provider ${status}`);
}

/** Fixed prompt parts keep every drawing in one style and keep the user's words short. */
export const IMAGE_STYLE =
  'Simple friendly flat illustration of a cooking step, top-down kitchen view, soft colours, no text, no letters, no numbers, no people, no hands';

export function imageRequestBody(prompt: string) {
  return { prompt: prompt.slice(0, 2000), steps: 4 };
}

/** The base64 image of a text-to-image answer, or throws a ProviderError. */
export function imageFromAnswer(body: unknown): string {
  const wrapped = body as { result?: { image?: unknown }; image?: unknown } | null;
  const image = wrapped?.result?.image ?? wrapped?.image;
  if (typeof image === 'string' && image.length > 100) return image;
  throw new ProviderError('failed', 'the answer had no image');
}
