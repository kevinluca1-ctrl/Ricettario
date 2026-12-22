/** @jest-environment node */
import { parseDraft, type DraftRecipeInput } from '../draft';
import { MAX_STEP_PHOTOS, stepPhotoCount, stepPhotoPlan } from '../coverPhoto';

function draftOf(input: Partial<DraftRecipeInput>) {
  const result = parseDraft({
    title: { value: 'Test' },
    language: 'de',
    steps: [{ text: 'Kochen.' }],
    source: { kind: 'url', url: 'https://eatsmarter.de/rezepte/x', name: 'EAT SMARTER' },
    ...input,
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}

const steps = [
  { text: 'Wasser kochen.', imageUrl: 'https://cdn.example.com/1.jpg' },
  { text: 'Pasta garen.' },
  { text: 'Sauce mischen.', imageUrl: 'https://cdn.example.com/3.jpg' },
];

describe('step photos of a website import', () => {
  it('gives each photo to the step with the same text, with the site as credit', () => {
    const plan = stepPhotoPlan(draftOf({ steps }), [
      { id: 's1', text: 'Wasser kochen.' },
      { id: 's2', text: 'Pasta garen.' },
      { id: 's3', text: ' Sauce mischen. ' },
    ]);
    expect(plan.map((item) => [item.stepId, item.url])).toEqual([
      ['s1', 'https://cdn.example.com/1.jpg'],
      ['s3', 'https://cdn.example.com/3.jpg'],
    ]);
    expect(plan[0]?.attribution).toMatchObject({ source: 'import', author: 'EAT SMARTER' });
  });

  it('leaves a photo out when its step was edited, removed or translated', () => {
    const plan = stepPhotoPlan(draftOf({ steps }), [
      { id: 's1', text: 'Boil water.' },
      { id: 's3', text: 'Sauce mischen.' },
    ]);
    expect(plan.map((item) => item.stepId)).toEqual(['s3']);
  });

  it('follows a reordered recipe by text and handles repeated texts one by one', () => {
    const repeated = draftOf({
      steps: [
        { text: 'Rühren.', imageUrl: 'https://cdn.example.com/a.jpg' },
        { text: 'Rühren.', imageUrl: 'https://cdn.example.com/b.jpg' },
      ],
    });
    const plan = stepPhotoPlan(repeated, [
      { id: 'x', text: 'Rühren.' },
      { id: 'y', text: 'Rühren.' },
    ]);
    expect(plan.map((item) => [item.stepId, item.url.slice(-5)])).toEqual([
      ['x', 'a.jpg'],
      ['y', 'b.jpg'],
    ]);
  });

  it('offers nothing for sources other than web pages and caps the number', () => {
    const typed = draftOf({ steps, source: { kind: 'text' } });
    expect(stepPhotoCount(typed)).toBe(0);
    expect(stepPhotoPlan(typed, [{ id: 's1', text: 'Wasser kochen.' }])).toEqual([]);
    const many = draftOf({
      steps: Array.from({ length: 20 }, (_, i) => ({
        text: `Schritt ${i}`,
        imageUrl: `https://cdn.example.com/${i}.jpg`,
      })),
    });
    expect(stepPhotoCount(many)).toBe(MAX_STEP_PHOTOS);
    const saved = many.steps.map((step, i) => ({ id: `s${i}`, text: step.text }));
    expect(stepPhotoPlan(many, saved)).toHaveLength(MAX_STEP_PHOTOS);
  });

  it('ignores addresses that are not http or https', () => {
    expect(
      stepPhotoCount(draftOf({ steps: [{ text: 'A', imageUrl: 'ftp://x.example/a.jpg' }] })),
    ).toBe(0);
  });
});
