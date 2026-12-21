// GENERATED from src/features/import/ai/receipt.ts by scripts/sync-functions.mjs. Do not edit here.
// "Read a shop receipt" (Phase 8, F19/F48): the AI looks at one to three photos of a receipt and
// copies what is printed: the shop, the date, and per line the product, how many, the pack
// content and the price. It copies; it never works out, rounds or guesses a price. The app then
// checks the lines against the printed total (pure code) and the user confirms every line
// before anything is saved. Shared with the Edge Function (zod and relative imports only).
import { z } from 'zod';

import { UNIT_CODES } from './units.ts';
import type { CallModel, ContentBlock } from './extract.ts';
import { askStructured } from './structured.ts';

export const RECEIPT_PROMPT_VERSION = 'receipt-1';
const LANGUAGE_NAMES = { de: 'German', en: 'English', it: 'Italian' } as const;
export const MAX_RECEIPT_PHOTO_CHARS = 7_000_000;

export const receiptRequestSchema = z.object({
  images: z
    .array(
      z.object({
        mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
        data: z.string().min(1).max(MAX_RECEIPT_PHOTO_CHARS),
      }),
    )
    .min(1)
    .max(3),
  uiLanguage: z.enum(['de', 'en', 'it']).default('en'),
});
export type ReceiptRequest = z.output<typeof receiptRequestSchema>;

/** What a line is: food, a consumable for the home, a lasting good, or not a product at all. */
export const RECEIPT_KINDS = ['food', 'household', 'durable', 'other'] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const money = z.number().min(-10_000).max(10_000);

/** A unit the app does not know moves out of the way instead of failing the whole receipt. */
function keepKnownUnit(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const line = value as { unit?: unknown };
  if (typeof line.unit !== 'string' || (UNIT_CODES as readonly string[]).includes(line.unit)) {
    return value;
  }
  return { ...value, unit: null };
}

const lineObject = z.object({
  /** The line as printed, for the user to compare with the paper. */
  text: z.string().trim().min(1).max(160),
  /** The product as a plain generic name, in the user's language ("Spaghetti"). */
  name: z.string().trim().min(1).max(120),
  /** How many packs or pieces were bought on this line. */
  count: z
    .number()
    .positive()
    .max(1000)
    .nullish()
    .transform((value) => value ?? 1),
  /** Content of one pack when the line says it ("500 g", "1 l"); null when it does not. */
  packQuantity: z
    .number()
    .positive()
    .max(100_000)
    .nullish()
    .transform((value) => value ?? null),
  unit: z
    .enum(UNIT_CODES)
    .nullish()
    .transform((value) => value ?? null),
  /** What the line cost in total, as printed (negative for a discount); null when unreadable. */
  lineTotal: money.nullish().transform((value) => value ?? null),
  kind: z.enum(RECEIPT_KINDS).catch('other'),
});
export const receiptLineSchema = z.preprocess(keepKnownUnit, lineObject);
export type ReceiptLine = z.output<typeof lineObject>;

export const receiptSchema = z.object({
  store: optionalText(120),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish()
    .transform((value) => value ?? null)
    .catch(null),
  currency: optionalText(3),
  /** The total printed at the bottom. */
  total: money.nullish().transform((value) => value ?? null),
  lines: z.array(receiptLineSchema).max(150),
});
export type Receipt = z.output<typeof receiptSchema>;

export function receiptSystemPrompt(language: keyof typeof LANGUAGE_NAMES): string {
  return `You read photographed shop receipts for a household app. Copy what is printed. Reply with one JSON object only, or {"notReceipt": true} if the photos show no receipt:
{"store": string|null, "date": "YYYY-MM-DD"|null, "currency": "EUR"|string|null, "total": number|null, "lines": [{"text": string, "name": string, "count": number, "packQuantity": number|null, "unit": one of [${UNIT_CODES.join(', ')}]|null, "lineTotal": number|null, "kind": "food"|"household"|"durable"|"other"}]}

Rules:
- Copy every number exactly as printed, with a decimal point (1,29 becomes 1.29). Never calculate, round, estimate or fill in a price. If a price cannot be read, use null.
- One entry per product line, in the order printed. "text" is the line as printed. "name" is the plain generic product in ${LANGUAGE_NAMES[language]} without brand or weight ("Spaghetti", "Vollmilch", "Toilet paper").
- "count" is how many were bought on the line (2 x 0,99 means count 2). "lineTotal" is the amount the line cost in total as printed, the count included.
- "packQuantity" and "unit" are the content of ONE pack when printed ("500g" means 500 and "g"; "1,5l" means 1.5 and "l"). Use null when the line gives no content. Never invent a content.
- "kind": "food" for food and drink; "household" for consumables for the home that are not food (cleaning products, toilet paper, soap, bin bags, batteries, light bulbs, pet food is "food"); "durable" for lasting goods (tools, clothes, electronics, kitchenware, toys); "other" for everything that is not a product: deposits (Pfand), bag fees, discounts, coupons, rounding, subtotals.
- Discount lines are "other" with a negative lineTotal. Do not repeat the total as a line.
- The same photos may show a long receipt in parts: continue the lines in order and never repeat a line.`;
}

export type ReceiptResult =
  | { ok: true; receipt: Receipt; promptVersion: string; model: string }
  | { ok: false; reason: 'not_a_receipt' | 'invalid' | 'model_error' };

export async function readReceipt(
  request: ReceiptRequest,
  callModel: CallModel,
): Promise<ReceiptResult> {
  const user: ContentBlock[] = [
    ...request.images.map((image): ContentBlock => ({
      type: 'image',
      source: { type: 'base64', media_type: image.mediaType, data: image.data },
    })),
    { type: 'text', text: 'Read this receipt.' },
  ];
  const result = await askStructured({
    system: receiptSystemPrompt(request.uiLanguage),
    user,
    schema: receiptSchema,
    refuseKey: 'notReceipt',
    callModel,
  });
  if (!result.ok) {
    return { ok: false, reason: result.reason === 'refused' ? 'not_a_receipt' : result.reason };
  }
  return {
    ok: true,
    receipt: result.data,
    promptVersion: RECEIPT_PROMPT_VERSION,
    model: result.model,
  };
}
