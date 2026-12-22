/** @jest-environment node */
import { parseDraft, type DraftRecipeInput } from '../draft';
import { MAX_STEP_PHOTOS, photoCount, stepPhotoPlan, stepPictures } from '../coverPhoto';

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

const countOf = (draft: ReturnType<typeof draftOf>) => photoCount(stepPictures(draft));

const steps = [
  { text: 'Wasser kochen.', imageUrls: ['https://cdn.example.com/1.jpg'] },
  { text: 'Pasta garen.' },
  { text: 'Sauce mischen.', imageUrls: ['https://cdn.example.com/3.jpg'] },
];

describe('step photos of a website import', () => {
  it('gives each photo to the step with the same text, with the site as credit', () => {
    const plan = stepPhotoPlan(draftOf({ steps }), [
      { id: 's1', text: 'Wasser kochen.' },
      { id: 's2', text: 'Pasta garen.' },
      { id: 's3', text: ' Sauce mischen. ' },
    ]);
    expect(plan.map((item) => [item.stepId, item.pictures[0]?.url])).toEqual([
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

  it('finds the steps again after the recipe was translated', () => {
    const translated = ['Boil water.', 'Cook the pasta.', 'Mix the sauce.'];
    const saved = [
      { id: 's3', text: 'Mix the sauce.' },
      { id: 's1', text: 'Boil water.' },
      { id: 's2', text: 'Cook the pasta.' },
    ];
    const plan = stepPhotoPlan(draftOf({ steps }), saved, translated);
    expect(plan.map((item) => item.stepId)).toEqual(['s1', 's3']);
  });

  it('keeps the photo of an edited step in its place, but never gives it to a moved one', () => {
    const edited = stepPhotoPlan(draftOf({ steps }), [
      { id: 's1', text: 'Wasser mit Salz kochen.' },
      { id: 's2', text: 'Pasta garen.' },
      { id: 's3', text: 'Sauce mischen.' },
    ]);
    expect(edited.map((item) => item.stepId)).toEqual(['s1', 's3']);
    const moved = stepPhotoPlan(draftOf({ steps }), [
      { id: 's2', text: 'Pasta garen.' },
      { id: 's1', text: 'Wasser mit Salz kochen.' },
      { id: 's3', text: 'Sauce mischen.' },
    ]);
    expect(moved.map((item) => item.stepId)).toEqual(['s3']);
  });

  it('follows a reordered recipe by text and handles repeated texts one by one', () => {
    const repeated = draftOf({
      steps: [
        { text: 'Rühren.', imageUrls: ['https://cdn.example.com/a.jpg'] },
        { text: 'Rühren.', imageUrls: ['https://cdn.example.com/b.jpg'] },
      ],
    });
    const plan = stepPhotoPlan(repeated, [
      { id: 'x', text: 'Rühren.' },
      { id: 'y', text: 'Rühren.' },
    ]);
    expect(plan.map((item) => [item.stepId, item.pictures[0]?.url.slice(-5)])).toEqual([
      ['x', 'a.jpg'],
      ['y', 'b.jpg'],
    ]);
  });

  it('offers nothing for sources other than web pages and caps the number', () => {
    const typed = draftOf({ steps, source: { kind: 'text' } });
    expect(countOf(typed)).toBe(0);
    expect(stepPhotoPlan(typed, [{ id: 's1', text: 'Wasser kochen.' }])).toEqual([]);
    const many = draftOf({
      steps: Array.from({ length: MAX_STEP_PHOTOS + 8 }, (_, i) => ({
        text: `Schritt ${i}`,
        imageUrls: [`https://cdn.example.com/${i}.jpg`],
      })),
    });
    expect(countOf(many)).toBe(MAX_STEP_PHOTOS);
    const saved = many.steps.map((step, i) => ({ id: `s${i}`, text: step.text }));
    expect(stepPhotoPlan(many, saved)).toHaveLength(MAX_STEP_PHOTOS);
  });

  it('ignores addresses that are not http or https', () => {
    expect(countOf(draftOf({ steps: [{ text: 'A', imageUrls: ['ftp://x.example/a.jpg'] }] }))).toBe(
      0,
    );
  });
});
