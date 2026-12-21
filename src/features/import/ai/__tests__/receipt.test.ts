/** @jest-environment node */
import { handleMode } from '../modes';
import { readReceipt, receiptRequestSchema, receiptSchema, receiptSystemPrompt } from '../receipt';
import { checkQuota, usageModeOf } from '../quota';
import { providerFor } from '../providers';

const request = receiptRequestSchema.parse({
  images: [{ mediaType: 'image/jpeg', data: 'AAAA' }],
  uiLanguage: 'de',
});
const good = {
  store: 'REWE',
  date: '2026-12-20',
  currency: 'EUR',
  total: 4.37,
  lines: [
    {
      text: 'BARILLA SPAGHETTI 500G',
      name: 'Spaghetti',
      count: 1,
      packQuantity: 500,
      unit: 'g',
      lineTotal: 1.29,
      kind: 'food',
    },
    {
      text: 'TOILETTENPAPIER 8ER',
      name: 'Toilettenpapier',
      count: 1,
      packQuantity: null,
      unit: null,
      lineTotal: 2.99,
      kind: 'household',
    },
    { text: 'PFAND', name: 'Pfand', lineTotal: 0.09, kind: 'other' },
  ],
};

describe('receipt reading', () => {
  it('tells the model to copy, never to calculate, and names the kinds', () => {
    const prompt = receiptSystemPrompt('de');
    expect(prompt).toContain('German');
    expect(prompt).toContain('Never calculate, round, estimate or fill in a price');
    expect(prompt).toContain('"household"');
    expect(prompt).toContain('"durable"');
  });

  it('sends every photo as an image block and returns the checked receipt', async () => {
    let content: unknown;
    const two = receiptRequestSchema.parse({
      images: [
        { mediaType: 'image/jpeg', data: 'AAAA' },
        { mediaType: 'image/jpeg', data: 'BBBB' },
      ],
    });
    const result = await readReceipt(two, async (_system, messages) => {
      content = messages[0]?.content;
      return JSON.stringify(good);
    });
    expect(result.ok && result.receipt.lines).toHaveLength(3);
    expect((JSON.stringify(content).match(/"type":"image"/g) ?? []).length).toBe(2);
  });

  it('fills in defaults and survives an unknown unit or kind', () => {
    const parsed = receiptSchema.parse({
      lines: [
        { text: 'Honig', name: 'Honig', unit: 'handful', kind: 'sweets', lineTotal: '1,2' },
      ].map((l) => ({ ...l, lineTotal: 1.2 })),
    });
    expect(parsed.lines[0]).toMatchObject({
      count: 1,
      unit: null,
      kind: 'other',
      lineTotal: 1.2,
      packQuantity: null,
    });
    expect(parsed.store).toBeNull();
  });

  it('refuses photos that are no receipt and reports a model that keeps failing', async () => {
    expect(await readReceipt(request, async () => '{"notReceipt": true}')).toEqual({
      ok: false,
      reason: 'not_a_receipt',
    });
    expect(await readReceipt(request, async () => 'not json')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(
      await readReceipt(request, async () => {
        throw new Error('down');
      }),
    ).toEqual({ ok: false, reason: 'model_error' });
  });

  it('is a mode of the function with its own cost and the free provider', async () => {
    expect(usageModeOf({ mode: 'receipt' })).toBe('receipt');
    expect(checkQuota([], 'receipt')).toEqual({ ok: true, cost: 6 });
    expect(providerFor('receipt', () => undefined)).toBe('cloudflare');
    expect(
      providerFor('receipt', (name) => (name === 'AI_PROVIDER_RECEIPT' ? 'anthropic' : undefined)),
    ).toBe('anthropic');
    const answer = await handleMode(
      { mode: 'receipt', images: [{ mediaType: 'image/jpeg', data: 'AAAA' }] },
      async () => JSON.stringify(good),
    );
    expect(answer?.status).toBe(200);
    expect((await handleMode({ mode: 'receipt', images: [] }, async () => ''))?.status).toBe(400);
    expect(
      (
        await handleMode(
          { mode: 'receipt', images: [{ mediaType: 'image/jpeg', data: 'A' }] },
          async () => '{"notReceipt":true}',
        )
      )?.status,
    ).toBe(422);
  });
});
