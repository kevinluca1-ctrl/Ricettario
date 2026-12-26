// A recipe as plain text for a chat (docs/PLAN.md Appendix B, WhatsApp template). Pure: all
// words come in as labels, so the same recipe exports in German, English or Italian.

export type ExportLabels = {
  servings: (count: number) => string;
  /** "1 serving = about 4 cookies". */
  servingSize: (size: string) => string;
  minutes: (total: number) => string;
  difficulty: string | null;
  /** "Spice 3 of 5 (Hot)", or null when the recipe says nothing about it. */
  spice: string | null;
  ingredients: string;
  method: string;
  tip: string;
  goodToKnow: string;
  createdWith: string;
  sharedBy: (name: string) => string;
  perPortion: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  source: string;
  alsoKnownAs: string;
  optional: string;
  shoppingTitle: string;
};

export type ExportLine = {
  /** Amount with its unit already written ("200 g"), or null. */
  amount: string | null;
  name: string;
  /** Preparation and alternatives: "finely chopped". */
  notes: readonly string[];
  groupLabel: string | null;
};

export type ExportStep = { text: string; temperatureC: number | null; durationSec: number | null };

export type RecipeExport = {
  title: string;
  /** The dish's other name (ADR-0023). */
  otherTitle?: string | null;
  servings: number;
  /** How much one serving is, or null. */
  servingSize?: string | null;
  totalMin: number | null;
  origin: string | null;
  /** Name of the user, on PDFs only and only when they asked for it. */
  author?: string | null;
  alsoKnownAs: readonly string[];
  /** Names of the diets the recipe fits. */
  diets: readonly string[];
  /** Per portion, already computed by the app; null leaves the line out. */
  macros: { kcal: number; proteinG: number; carbsG: number; fatG: number } | null;
  lines: readonly ExportLine[];
  steps: readonly ExportStep[];
  tip: string | null;
  /** About the dish itself; null when there is none or it is left out. */
  goodToKnow: string | null;
  source: string | null;
};

/** "20 servings (1 serving = about 4 cookies)". */
export function servingsFact(
  recipe: Pick<RecipeExport, 'servings' | 'servingSize'>,
  labels: Pick<ExportLabels, 'servings' | 'servingSize'>,
): string {
  const servings = labels.servings(recipe.servings);
  return recipe.servingSize ? `${servings} (${labels.servingSize(recipe.servingSize)})` : servings;
}

const round = (value: number) => String(Math.round(value));

export function macroLine(m: NonNullable<RecipeExport['macros']>, labels: ExportLabels): string {
  return `${labels.perPortion}: ${round(m.kcal)} ${labels.kcal} · ${round(m.proteinG)} g ${labels.protein} · ${round(m.carbsG)} g ${labels.carbs} · ${round(m.fatG)} g ${labels.fat}`;
}

/** Temperature and time of a step, written out. */
export function stepExtras(step: ExportStep, labels: Pick<ExportLabels, 'minutes'>): string[] {
  return [
    step.temperatureC !== null ? `${round(step.temperatureC)} °C` : null,
    step.durationSec !== null
      ? labels.minutes(Math.max(1, Math.round(step.durationSec / 60)))
      : null,
  ].filter((part): part is string => part !== null);
}

export function recipeToText(recipe: RecipeExport, labels: ExportLabels): string {
  const out: string[] = [`*🍽 ${recipe.title}*`];
  if (recipe.otherTitle) out.push(`_${recipe.otherTitle}_`);
  const facts = [
    servingsFact(recipe, labels),
    recipe.totalMin ? labels.minutes(recipe.totalMin) : null,
    labels.difficulty,
    labels.spice,
  ].filter(Boolean);
  out.push(`_${facts.join(' · ')}_`);
  if (recipe.origin) out.push(`_${recipe.origin}_`);
  if (recipe.alsoKnownAs.length > 0) {
    out.push(`_${labels.alsoKnownAs}: ${recipe.alsoKnownAs.join(', ')}_`);
  }
  if (recipe.diets.length > 0) out.push(`_${recipe.diets.join(' · ')}_`);
  if (recipe.macros) out.push(`_${macroLine(recipe.macros, labels)}_`);

  out.push('', `*${labels.ingredients}*`);
  let group: string | null = null;
  for (const line of recipe.lines) {
    if (line.groupLabel !== group && line.groupLabel) out.push(`_${line.groupLabel}_`);
    group = line.groupLabel;
    const note = line.notes.length > 0 ? ` (${line.notes.join(', ')})` : '';
    out.push(`• ${[line.amount, line.name].filter(Boolean).join(' ')}${note}`);
  }

  if (recipe.steps.length > 0) {
    out.push('', `*${labels.method}*`);
    recipe.steps.forEach((step, index) => {
      const extras = stepExtras(step, labels);
      out.push(`${index + 1}. ${step.text}${extras.length > 0 ? ` (${extras.join(', ')})` : ''}`);
    });
  }

  if (recipe.tip) out.push('', `💡 ${labels.tip}: ${recipe.tip}`);
  if (recipe.goodToKnow) out.push('', `*${labels.goodToKnow}*`, recipe.goodToKnow);
  if (recipe.source) out.push('', `_${labels.source}: ${recipe.source}_`);
  out.push('', `_${labels.createdWith}_`);
  return out.join('\n');
}

/** The shopping list as text, open items first and checked ones left out. */
export function shoppingToText(
  items: readonly { amount: string | null; name: string }[],
  labels: Pick<ExportLabels, 'shoppingTitle' | 'createdWith'>,
): string {
  return [
    `*🛒 ${labels.shoppingTitle}*`,
    ...items.map((item) => `• ${[item.amount, item.name].filter(Boolean).join(' ')}`),
    '',
    `_${labels.createdWith}_`,
  ].join('\n');
}
