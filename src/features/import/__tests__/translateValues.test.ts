/** @jest-environment node */
import {
  emptyIngredient,
  emptyStep,
  toFormValues,
  type RecipeFormValues,
} from '@/features/recipes/form';

import { translatableTexts } from '../translateValues';

function values(): RecipeFormValues {
  const base = toFormValues(null, 'en');
  const ingredient = {
    ...emptyIngredient(),
    rawText: 'Eier',
    preparation: 'zimmerwarm',
    quantity: '3',
  };
  const plain = { ...emptyIngredient(), rawText: 'Salz' };
  const step = { ...emptyStep(), text: 'Bei 180 °C backen.', minutes: '25', temperature: '180' };
  return {
    ...base,
    title: 'Spaghetti Carbonara',
    notes: 'Schmeckt am besten frisch.',
    ingredients: [{ key: 'g', kind: 'group', label: 'Für die Soße' }, ingredient, plain],
    steps: [step],
  };
}

describe('texts of the review form that the translator may change', () => {
  it('lists only words, in a fixed order, and skips empty fields', () => {
    expect(translatableTexts(values()).texts).toEqual([
      'Spaghetti Carbonara',
      'Schmeckt am besten frisch.',
      'Für die Soße',
      'Eier',
      'zimmerwarm',
      'Salz',
      'Bei 180 °C backen.',
    ]);
  });

  it('puts the translation back and leaves every number, unit and id alone', () => {
    const original = values();
    const { texts, apply } = translatableTexts(original);
    const result = apply(texts.map((text) => `EN ${text}`));
    expect(result.title).toBe('EN Spaghetti Carbonara');
    expect(result.notes).toBe('EN Schmeckt am besten frisch.');
    expect(result.description).toBe('');
    const [group, eggs, salt] = result.ingredients;
    expect(group).toMatchObject({ kind: 'group', label: 'EN Für die Soße' });
    expect(eggs).toMatchObject({ rawText: 'EN Eier', preparation: 'EN zimmerwarm', quantity: '3' });
    expect(salt).toMatchObject({ rawText: 'EN Salz', preparation: '' });
    expect(result.steps[0]).toMatchObject({
      text: 'EN Bei 180 °C backen.',
      minutes: '25',
      temperature: '180',
    });
    expect(original.title).toBe('Spaghetti Carbonara');
  });
});
