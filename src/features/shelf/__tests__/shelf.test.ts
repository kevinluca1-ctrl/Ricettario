/** @jest-environment node */
import { handleMode } from '@/features/import/ai/modes';
import { inventorySchema, inventorySystemPrompt } from '@/features/import/ai/inventory';
import { usageModeOf } from '@/features/import/ai/quota';

import { buildShelfRows } from '../shelf';

const resolve = (name: string) => (/milk/i.test(name) ? 'milk' : null);
const seen = (items: unknown[]) => inventorySchema.parse({ items });

describe('reading a shelf', () => {
  it('forbids guessing weights and keeps a broken line usable', () => {
    expect(inventorySystemPrompt({ place: 'fridge', uiLanguage: 'de' })).toContain(
      'Never estimate a weight by eye',
    );
    expect(seen([{ name: 'Milk', quantity: -2, unit: 'blob', confidence: 'very' }]).items).toEqual([
      { name: 'Milk', quantity: null, unit: null, confidence: 'low' },
    ]);
  });

  it('answers the inventory mode and says when nothing is seen', async () => {
    const body = { mode: 'inventory', images: [{ mediaType: 'image/jpeg', data: 'AA' }] };
    const ok = await handleMode(
      body,
      async () => '{"items":[{"name":"Milk","confidence":"high"}]}',
    );
    expect(ok?.status).toBe(200);
    const none = await handleMode(body, async () => '{"nothingSeen": true}');
    expect(none).toEqual({ status: 422, body: { error: 'nothing_seen' } });
    expect((await handleMode({ mode: 'inventory' }, async () => ''))?.status).toBe(400);
    expect(usageModeOf(body)).toBe('inventory');
  });
});

describe('rows to check', () => {
  it('ticks sure foods, not guesses, surest first', () => {
    const rows = buildShelfRows(
      seen([
        { name: 'Box', confidence: 'low' },
        { name: 'Milk', quantity: 1, unit: 'l', confidence: 'high' },
      ]),
      resolve,
      'fridge',
      [],
    );
    expect(rows.map((row) => [row.name, row.include])).toEqual([
      ['Milk', true],
      ['Box', false],
    ]);
    expect(rows[0]).toMatchObject({ ingredientId: 'milk', location: 'fridge' });
  });

  it('merges the same food and never ticks what is already noted', () => {
    const rows = buildShelfRows(
      seen([
        { name: 'Milk', quantity: 1, unit: 'l', confidence: 'medium' },
        { name: 'Whole milk', quantity: 500, unit: 'ml', confidence: 'high' },
      ]),
      resolve,
      'fridge',
      [{ id: 'm1', ingredientId: 'milk', name: 'Milk', location: 'fridge' }],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: 1.5, include: false, existingId: 'm1' });
  });
});
