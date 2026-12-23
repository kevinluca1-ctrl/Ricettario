/** @jest-environment node */
import { draftEnvelopeSchema, needsReview, parseDraft, type DraftRecipeInput } from '../draft';

/** A handwritten card as the reader might return it: one unreadable amount, one unclear flour. */
const handwritten: DraftRecipeInput = {
  title: { value: 'Omas Apfelkuchen', confidence: 'high' },
  language: 'de',
  servings: { value: 12, confidence: 'medium' },
  prepMin: 30,
  cookMin: 45,
  cuisine: 'Deutsch',
  course: 'Kuchen',
  ingredients: [
    { rawText: '250 g Mehl (Type 405?)', name: 'Mehl Type 405', quantity: 250, unit: 'g' },
    {
      rawText: '2 oder 3 Eier',
      name: 'Eier',
      quantity: 2,
      unit: 'pc',
      confidence: 'low',
    },
    { rawText: '1 Becher Sahne', name: 'Sahne', quantity: 1, unitText: 'Becher' },
  ],
  steps: [
    { text: 'Teig kneten und 30 Minuten ruhen lassen.', durationMin: 30 },
    { text: 'Bei 180 Grad backen.', temperatureC: 180, durationMin: 45 },
  ],
  origin: { placeName: 'Schwaben', countryCode: 'DE', confidence: 'low' },
  source: { kind: 'photo_text', name: 'Omas Rezeptbuch' },
  uncertainties: [
    {
      id: 'u1',
      field: 'ingredients.1.quantity',
      question: 'Wie viele Eier: 2 oder 3?',
      options: ['2', '3'],
      suggested: '2',
    },
    {
      id: 'u2',
      field: 'ingredients.0',
      question: 'Ist das Mehl Type 405 oder 550?',
      options: ['405', '550'],
    },
  ],
};

describe('draft recipe contract', () => {
  it('accepts a full draft and fills the defaults', () => {
    const result = parseDraft(handwritten);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { draft } = result;
    expect(draft.ingredients[2]).toMatchObject({
      unit: null,
      unitText: 'Becher',
      confidence: 'high',
    });
    expect(draft.steps[0]?.imageUrls).toEqual([]);
    expect(draft.tags).toEqual([]);
    expect(draft.source).toEqual({
      kind: 'photo_text',
      url: null,
      name: 'Omas Rezeptbuch',
      author: null,
      license: null,
    });
  });

  it('marks unknown servings as low when the reader leaves them out', () => {
    const { servings: _servings, ...rest } = handwritten;
    const result = parseDraft(rest);
    expect(result.ok && result.draft.servings).toEqual({ value: null, confidence: 'low' });
  });

  it('lists what the user must check: not high, the origin, and open questions', () => {
    const result = parseDraft(handwritten);
    if (!result.ok) throw new Error(result.error);
    expect(needsReview(result.draft)).toEqual([
      'servings',
      'ingredients.1',
      'origin',
      'ingredients.1.quantity',
      'ingredients.0',
    ]);
  });

  it('rejects drafts the app could not use and says why, for the one retry', () => {
    const empty = parseDraft({ ...handwritten, ingredients: [], steps: [] });
    expect(empty).toEqual({ ok: false, error: 'ingredients: A draft needs ingredients or steps' });

    const wrong = parseDraft({
      ...handwritten,
      title: { value: '', confidence: 'sure' },
      ingredients: [{ rawText: '1 Prise Salz', name: 'Salz', unit: 'Prise' }],
      origin: { placeName: 'Bayern', countryCode: 'Germany' },
    });
    expect(wrong.ok).toBe(false);
    if (wrong.ok) return;
    expect(wrong.error).toContain('title.value');
    expect(wrong.error).toContain('title.confidence');
    expect(wrong.error).toContain('ingredients.0.unit');
    expect(wrong.error).toContain('origin.countryCode');

    expect(parseDraft('not json').ok).toBe(false);
  });

  it('records how a draft was made', () => {
    const envelope = draftEnvelopeSchema.parse({
      draft: handwritten,
      reader: 'ai',
      promptVersion: 'extract-2026-12-07',
      model: 'claude-sonnet-5-5',
      createdAt: 1,
    });
    expect(envelope.draft.title.value).toBe('Omas Apfelkuchen');
    expect(() =>
      draftEnvelopeSchema.parse({ draft: handwritten, reader: 'guess', createdAt: 1 }),
    ).toThrow();
  });
});
