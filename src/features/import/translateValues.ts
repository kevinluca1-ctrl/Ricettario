import type { RecipeFormValues } from '@/features/recipes/form';

/**
 * The words of the review form the AI translator may change: title, description, yield, serving size, notes,
 * good to know, ingredient names, preparations, group labels and steps. Amounts, units, times and ids
 * are never sent and never touched. `apply` returns new values with the translations put
 * back at the same places.
 */
export function translatableTexts(values: RecipeFormValues): {
  texts: string[];
  apply: (translated: string[]) => RecipeFormValues;
} {
  const texts: string[] = [];
  const slots: ((value: string, target: RecipeFormValues) => void)[] = [];
  const add = (text: string, set: (value: string, target: RecipeFormValues) => void) => {
    if (text.trim() === '') return;
    texts.push(text);
    slots.push(set);
  };

  add(values.title, (value, target) => void (target.title = value));
  add(values.description, (value, target) => void (target.description = value));
  add(values.yieldNote, (value, target) => void (target.yieldNote = value));
  add(values.servingSize, (value, target) => void (target.servingSize = value));
  add(values.notes, (value, target) => void (target.notes = value));
  add(values.goodToKnow, (value, target) => void (target.goodToKnow = value));
  values.ingredients.forEach((row, index) => {
    if (row.kind === 'group') {
      add(row.label, (value, target) => {
        const item = target.ingredients[index];
        if (item?.kind === 'group') item.label = value;
      });
      return;
    }
    add(row.rawText, (value, target) => {
      const item = target.ingredients[index];
      if (item?.kind === 'ingredient') item.rawText = value;
    });
    add(row.preparation, (value, target) => {
      const item = target.ingredients[index];
      if (item?.kind === 'ingredient') item.preparation = value;
    });
  });
  values.steps.forEach((step, index) => {
    add(step.text, (value, target) => {
      const item = target.steps[index];
      if (item) item.text = value;
    });
  });

  return {
    texts,
    apply: (translated) => {
      const copy: RecipeFormValues = {
        ...values,
        ingredients: values.ingredients.map((row) => ({ ...row })),
        steps: values.steps.map((step) => ({ ...step })),
      };
      slots.forEach((set, position) => {
        const value = translated[position];
        if (value !== undefined) set(value, copy);
      });
      return copy;
    },
  };
}
