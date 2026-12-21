// "Start from a known recipe" (F56, docs/PLAN.md 6.10 level 5): turns a TheMealDB meal into
// a draft for the normal questions and review screens. Pure: meal in, draft out. The
// answers come through the Edge Function (the supporter key is a secret there); nothing
// about the user is sent, only a search word or a meal id (docs/SOURCES.md section 5).
import { z } from 'zod';

import { parseDraft, type DraftRecipe, type DraftRecipeInput } from './draft';
import { parseIngredientLine } from './ingredientLine';
import { stepNumbers } from './jsonLd';

const text = z.string().nullish();

export const mealSchema = z
  .object({
    idMeal: z.string().min(1),
    strMeal: z.string().min(1),
    strCategory: text,
    strArea: text,
    strInstructions: text,
    strMealThumb: text,
    strTags: text,
    strSource: text,
    strCreativeCommonsConfirmed: text,
    strCreativeCommons: text,
  })
  .catchall(z.unknown());

export type Meal = z.infer<typeof mealSchema>;

export const mealResponseSchema = z.object({ meals: z.array(mealSchema).nullable() });

/** What the search list shows for one result. */
export type MealSummary = {
  id: string;
  name: string;
  category: string | null;
  area: string | null;
  thumb: string | null;
};

export function summaryOf(meal: Meal): MealSummary {
  return {
    id: meal.idMeal,
    name: meal.strMeal,
    category: meal.strCategory?.trim() || null,
    area: meal.strArea?.trim() || null,
    thumb: meal.strMealThumb?.trim() || null,
  };
}

/** The page of the meal on TheMealDB, kept as the recipe's source. */
export function mealUrl(id: string): string {
  return `https://www.themealdb.com/meal/${encodeURIComponent(id)}`;
}

function value(meal: Meal, key: string): string {
  const item = meal[key];
  return typeof item === 'string' ? item.trim() : '';
}

/** The meal's image may be kept only when TheMealDB flags it as Creative Commons. */
export function imageIsCreativeCommons(meal: Meal): boolean {
  return [meal.strCreativeCommonsConfirmed, meal.strCreativeCommons].some(
    (flag) => flag?.trim().toLowerCase() === 'yes',
  );
}

/** The method is one text: a step per paragraph, "STEP 1" headings and numbers dropped. */
export function mealSteps(instructions: string): string[] {
  const lines = instructions
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter((line) => line && !/^(?:step\s*)?\d+[.):]?$/i.test(line))
    .map((line) => line.replace(/^(?:step\s*)?\d+[.):]\s*/i, '').trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;
  // One block of text: cut it into steps of a few sentences.
  const sentences = (lines[0] ?? '').match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [];
  const steps: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    current = `${current} ${sentence}`.trim();
    if (current.length >= 160) {
      steps.push(current);
      current = '';
    }
  }
  if (current) steps.push(current);
  return steps;
}

function ingredientsOf(meal: Meal): NonNullable<DraftRecipeInput['ingredients']> {
  const rows: NonNullable<DraftRecipeInput['ingredients']> = [];
  for (let index = 1; index <= 20; index++) {
    const name = value(meal, `strIngredient${index}`);
    if (!name) continue;
    const measure = value(meal, `strMeasure${index}`);
    const parsed = parseIngredientLine(`${measure} ${name}`.trim());
    const own = parsed.name.toLowerCase().endsWith(name.toLowerCase());
    // The ingredient field is the name; words in front of it ("large") are a preparation.
    const lead = own ? parsed.name.slice(0, parsed.name.length - name.length).trim() : '';
    const unplaced = parsed.quantity === null && measure !== '' && parsed.unit === null;
    rows.push({
      rawText: parsed.rawText,
      name: own ? name : parsed.name,
      quantity: parsed.quantity,
      unit: parsed.unit,
      unitText: unplaced ? measure : parsed.unitText,
      preparation: parsed.preparation ?? (lead || null),
      optional: parsed.optional,
      confidence: unplaced || parsed.quantityMax !== null ? 'medium' : 'high',
    });
  }
  return rows;
}

const COURSE_CATEGORIES = new Set(['breakfast', 'dessert', 'side', 'starter']);

/** The meal as a draft, or null when it has neither ingredients nor a method. */
export function mealToDraft(meal: Meal): DraftRecipe | null {
  const steps = mealSteps(meal.strInstructions ?? '').map((step) => ({
    text: step,
    ...stepNumbers(step),
  }));
  const tags = (meal.strTags ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0 && tag.length <= 40);
  // The category is mostly a main ingredient or diet (Pork, Pasta, Vegan), not a course.
  const category = meal.strCategory?.trim() || null;
  const isCourse = category !== null && COURSE_CATEGORIES.has(category.toLowerCase());
  if (category && !isCourse && !tags.some((tag) => tag.toLowerCase() === category.toLowerCase())) {
    tags.push(category);
  }
  const parsed = parseDraft({
    title: { value: meal.strMeal, confidence: 'high' },
    language: 'en',
    cuisine: meal.strArea?.trim() || null,
    course: isCourse ? category : null,
    tags: [...new Set(tags)].slice(0, 20),
    ingredients: ingredientsOf(meal),
    steps,
    imageUrl:
      imageIsCreativeCommons(meal) && /^https?:\/\//.test(meal.strMealThumb ?? '')
        ? meal.strMealThumb
        : null,
    source: { kind: 'themealdb', url: mealUrl(meal.idMeal), name: 'TheMealDB', author: null },
  } satisfies DraftRecipeInput);
  return parsed.ok ? parsed.draft : null;
}
