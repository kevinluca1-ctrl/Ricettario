import { listIngredients } from '@/db/repositories/ingredients';
import { lineNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import type { Substitution } from '@/features/import/ai/variant';

import { applySubstitutions, buildDietVariant, describeReasons, type Line } from '../dietVariant';

let db: AppDb;
let idOf: (name: string) => string;
beforeAll(async () => {
  db = await createTestDb();
  runSeed(db);
  const all = listIngredients(db);
  idOf = (name) => {
    const found = all.find((i) => i.names.en?.toLowerCase() === name.toLowerCase());
    if (!found) throw new Error(`No seeded ingredient ${name}`);
    return found.id;
  };
});

const line = (
  rawText: string,
  ingredientId: string | null,
  quantity: number,
  unit: Line['unit'],
): Line => ({
  ingredientId,
  rawText,
  quantity,
  unit,
  preparation: null,
  groupLabel: null,
  optional: false,
  scalingRule: 'linear',
  includeInNutrition: false,
  alternatives: [],
});

const sub = (s: Partial<Substitution> & Pick<Substitution, 'index' | 'action'>): Substitution => ({
  reason: '',
  ...s,
});

function setup() {
  const keto = listDietDefinitions(db).find((rule) => rule.id === 'keto');
  if (!keto) throw new Error('no keto');
  const lines = [
    line('300 g Spaghetti', idOf('Spaghetti'), 300, 'g'),
    line('200 g Minced beef', idOf('Minced beef'), 200, 'g'),
    line('2 tbsp Olive oil', idOf('Olive oil'), 2, 'tbsp'),
  ];
  const resolve = (name: string) => {
    const hit = listIngredients(db).find((i) => i.names.en?.toLowerCase() === name.toLowerCase());
    return hit?.id ?? null;
  };
  return { keto, lines, resolve, inputsOf: (l: readonly Line[]) => lineNutritionInputs(db, l) };
}

describe('diet variant (deterministic half)', () => {
  it('replaces and removes lines, keeping the rest and linking known names', () => {
    const { lines, resolve } = setup();
    const next = applySubstitutions(
      lines,
      [
        sub({ index: 0, action: 'replace', name: 'Olive oil', quantity: 50, unit: 'g' }),
        sub({ index: 1, action: 'remove' }),
      ],
      resolve,
    );
    expect(next.map((l) => l.rawText)).toEqual(['50 g Olive oil', '2 tbsp Olive oil']);
    expect(next[0]?.ingredientId).toBe(idOf('Olive oil'));
    expect(
      applySubstitutions(
        lines,
        [sub({ index: 0, action: 'replace', name: 'Nope Root', quantity: 1, unit: 'zz' })],
        resolve,
      )[0],
    ).toMatchObject({ ingredientId: null, unit: null });
  });

  it('keeps a variant that meets the rule after the first proposal', async () => {
    const { keto, lines, resolve, inputsOf } = setup();
    const propose = jest.fn(async () => ({
      substitutions: [sub({ index: 0, action: 'remove' })],
      summary: 'No pasta',
    }));
    const outcome = await buildDietVariant({
      lines,
      servings: 2,
      rule: keto,
      propose,
      resolve,
      inputsOf,
    });
    expect(outcome?.before.result.status).toBe('not_compliant');
    expect(outcome?.after.result.status).toBe('compliant');
    expect(outcome?.attempts).toBe(1);
    expect(propose).toHaveBeenCalledTimes(1);
    expect(outcome?.after.nutrition.carbsG).toBeLessThan(outcome?.before.nutrition.carbsG ?? 0);
  });

  it('retries once with the reasons, then shows why it still fails', async () => {
    const { keto, lines, resolve, inputsOf } = setup();
    const feedbacks: string[] = [];
    const propose = jest.fn(async (feedback: string) => {
      feedbacks.push(feedback);
      return { substitutions: [], summary: 'Nothing to change' };
    });
    const outcome = await buildDietVariant({
      lines,
      servings: 2,
      rule: keto,
      propose,
      resolve,
      inputsOf,
    });
    expect(propose).toHaveBeenCalledTimes(2);
    expect(feedbacks[0]).toBe('');
    expect(feedbacks[1]).toContain('carbsG');
    expect(outcome?.attempts).toBe(2);
    expect(outcome?.after.result.status).toBe('not_compliant');
    expect(describeReasons(outcome?.after.result.reasons ?? [])).toContain('over the limit');
  });

  it('returns nothing when the AI gives no proposal', async () => {
    const { keto, lines, resolve, inputsOf } = setup();
    expect(
      await buildDietVariant({
        lines,
        servings: 2,
        rule: keto,
        propose: async () => null,
        resolve,
        inputsOf,
      }),
    ).toBeNull();
  });
});
