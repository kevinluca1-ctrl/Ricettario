/** @jest-environment node */
import { enrichmentSchema } from '../ai/enrich';
import { parseDraft } from '../draft';
import { aiFilledFields, aiSuggestions, mergeEnrichment } from '../enrichMerge';
import { toFormValues } from '@/features/recipes/form';

function draft(extra: object = {}) {
  const result = parseDraft({
    title: { value: 'Carbonara' },
    language: 'en',
    cuisine: 'Italian',
    tags: ['Pasta', 'Egg'],
    steps: [{ text: 'Cook.' }],
    source: { kind: 'themealdb', url: 'https://www.themealdb.com/meal/1', name: 'TheMealDB' },
    ...extra,
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}
const enrichment = enrichmentSchema.parse({
  cuisine: 'Roman',
  course: 'Main course',
  tags: ['pasta', 'Quick'],
  themes: ['Roman cuisine', 'Cucina povera'],
  difficulty: 'medium',
  servings: 4,
  prepMin: 10,
  cookMin: 15,
  localDishName: 'Spaghetti alla carbonara',
  origin: { placeName: 'Rome', countryCode: 'IT' },
});

describe('merging AI suggestions into a draft', () => {
  it('fills empty fields and never replaces what the source said', () => {
    const merged = mergeEnrichment(draft({ prepMin: 20 }), enrichment);
    expect(merged.cuisine).toBe('Italian');
    expect(merged.course).toBe('Main course');
    expect(merged.prepMin).toBe(20);
    expect(merged.cookMin).toBe(15);
    expect(merged.difficulty).toBe('medium');
    expect(merged.localDishName).toBe('Spaghetti alla carbonara');
    expect(merged.origin).toEqual({ placeName: 'Rome', countryCode: 'IT', confidence: 'medium' });
  });

  it('joins tags without doubles and adds themes', () => {
    const merged = mergeEnrichment(draft(), enrichment);
    expect(merged.tags).toEqual(['Pasta', 'Egg', 'Quick']);
    expect(merged.themes).toEqual(['Roman cuisine', 'Cucina povera']);
  });

  it('keeps a suggested serving count as a question, not as a fact', () => {
    const merged = mergeEnrichment(draft(), enrichment);
    expect(merged.servings).toEqual({ value: 4, confidence: 'medium' });
    const known = mergeEnrichment(
      draft({ servings: { value: 2, confidence: 'high' } }),
      enrichment,
    );
    expect(known.servings).toEqual({ value: 2, confidence: 'high' });
  });
});

describe('marking what the AI filled in', () => {
  it('lists only fields that were empty in the source', () => {
    const before = draft();
    const after = mergeEnrichment(before, enrichment);
    expect(aiFilledFields(before, after).sort()).toEqual(
      [
        'course',
        'cookMin',
        'difficulty',
        'dishLocalName',
        'origins',
        'prepMin',
        'servings',
        'tags',
        'themeIds',
      ].sort(),
    );
    // The cuisine was in the source, so it is not marked.
    expect(aiFilledFields(before, after)).not.toContain('cuisine');
    expect(aiFilledFields(before, before)).toEqual([]);
  });

  it('marks a field only when the form really holds a value for it', () => {
    const values = toFormValues(null, 'en');
    expect(aiSuggestions(values, ['course', 'prepMin'])).toEqual({});
    expect(
      aiSuggestions({ ...values, course: 'course.main_course', prepMin: '10' }, [
        'course',
        'prepMin',
        'cookMin',
      ]),
    ).toEqual({
      course: 'ai',
      prepMin: 'ai',
    });
  });
});
