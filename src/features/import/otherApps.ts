// Recipes from other recipe apps (F62): Paprika (.paprikarecipes, gzip files in a ZIP) and
// Mealie (JSON or a ZIP of JSON files). Each recipe becomes a draft for the normal review
// flow, so nothing is saved before the user confirms. Pure apart from reading the bytes.
import JSZip from 'jszip';
import pako from 'pako';

import { parseDraft, type DraftRecipe, type DraftRecipeInput } from './draft';
import { parseIngredientLine } from './ingredientLine';
import { stepNumbers } from './jsonLd';
import { mealSteps } from './mealDb';

type Json = unknown;
type Row = NonNullable<DraftRecipeInput['ingredients']>[number];

const isRecord = (value: Json): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: Json): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
const list = (value: Json): Json[] => (Array.isArray(value) ? value : []);

/** "1 hr 30 min", "45 minutes", "PT1H30M", "1:30", "90" give minutes; anything else is null. */
export function durationMinutes(value: Json): number | null {
  if (typeof value === 'number') return value > 0 ? Math.round(value) : null;
  const text = str(value);
  if (!text) return null;
  const iso = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(text);
  if (iso && (iso[1] || iso[2])) return Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
  const clock = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  let total = 0;
  let found = false;
  for (const match of text.matchAll(
    /(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hours?|std|stunden?|ore|ora|m|min|mins|minutes?|minuten|minuti)\b/gi,
  )) {
    found = true;
    const amount = Number((match[1] ?? '0').replace(',', '.'));
    total += /^(h|hr|hrs|hour|hours|std|stunde|stunden|ore|ora)$/i.test(match[2] ?? '')
      ? amount * 60
      : amount;
  }
  if (found) return Math.round(total);
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** The first number of "4 servings", "Serves 6", "Makes 12 cookies"; null when there is none. */
export function servingsOf(value: Json): number | null {
  if (typeof value === 'number') return value > 0 ? value : null;
  const match = /(\d+(?:[.,]\d+)?)/.exec(str(value) ?? '');
  const number = match ? Number((match[1] ?? '').replace(',', '.')) : NaN;
  return number > 0 && number <= 1000 ? number : null;
}

/** Ingredient lines to draft rows; a line ending in a colon heads the lines after it. */
export function rowsFromLines(lines: readonly string[]): Row[] {
  const rows: Row[] = [];
  let group: string | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[^\d].{0,60}:$/.test(line)) {
      group = line.slice(0, -1).trim();
      continue;
    }
    const parsed = parseIngredientLine(line);
    rows.push({
      rawText: parsed.rawText,
      name: parsed.name || parsed.rawText,
      quantity: parsed.quantity,
      unit: parsed.unit,
      unitText: parsed.unitText,
      preparation: parsed.preparation,
      groupLabel: group,
      optional: parsed.optional,
      confidence: parsed.quantityMax !== null ? 'medium' : 'high',
    });
  }
  return rows;
}

function stepsFrom(texts: readonly string[]) {
  return texts.map((text) => ({ text, ...stepNumbers(text) }));
}

function build(input: DraftRecipeInput): DraftRecipe | null {
  const parsed = parseDraft(input);
  return parsed.ok ? parsed.draft : null;
}

const sourceUrl = (value: Json): string | null => {
  const text = str(value);
  return text && /^https?:\/\//.test(text) ? text : null;
};

/** One Paprika recipe (the JSON inside a .paprikarecipe file). */
export function paprikaToDraft(json: Json): DraftRecipe | null {
  if (!isRecord(json)) return null;
  const title = str(json.name);
  if (!title) return null;
  const notes = [str(json.notes), str(json.nutritional_info)].filter(Boolean).join('\n\n');
  return build({
    title: { value: title, confidence: 'high' },
    description: str(json.description),
    language: 'other',
    servings: { value: servingsOf(json.servings), confidence: 'medium' },
    prepMin: durationMinutes(json.prep_time),
    cookMin: durationMinutes(json.cook_time),
    tags: list(json.categories)
      .flatMap((c) => (str(c) ? [str(c) as string] : []))
      .slice(0, 20),
    ingredients: rowsFromLines((str(json.ingredients) ?? '').split(/\r?\n/)),
    steps: stepsFrom(mealSteps(str(json.directions) ?? '')),
    notes: notes || null,
    source: {
      kind: 'text',
      url: sourceUrl(json.source_url),
      name: str(json.source) ?? 'Paprika',
    },
  });
}

/** One Mealie recipe (its JSON export). */
export function mealieToDraft(json: Json): DraftRecipe | null {
  if (!isRecord(json)) return null;
  const title = str(json.name);
  if (!title) return null;
  const lines = list(json.recipeIngredient ?? json.recipe_ingredient).flatMap((item) => {
    if (typeof item === 'string') return [item];
    if (!isRecord(item)) return [];
    const unit = isRecord(item.unit) ? str(item.unit.name) : null;
    const food = isRecord(item.food) ? str(item.food.name) : null;
    const built = [item.quantity ? String(item.quantity) : null, unit, food, str(item.note)]
      .filter(Boolean)
      .join(' ');
    const text = str(item.originalText) ?? str(item.display) ?? (built || null);
    return text ? [text] : [];
  });
  const steps = list(json.recipeInstructions ?? json.recipe_instructions).flatMap((item) => {
    const text = typeof item === 'string' ? str(item) : isRecord(item) ? str(item.text) : null;
    return text ? [text] : [];
  });
  const names = (value: Json): string[] =>
    list(value).flatMap((item) => {
      const name = typeof item === 'string' ? str(item) : isRecord(item) ? str(item.name) : null;
      return name ? [name] : [];
    });
  const notes = list(json.notes).flatMap((item) =>
    isRecord(item) ? [[str(item.title), str(item.text)].filter(Boolean).join(': ')] : [],
  );
  return build({
    title: { value: title, confidence: 'high' },
    description: str(json.description),
    language: 'other',
    servings: {
      value:
        servingsOf(json.recipeServings ?? json.recipe_servings) ??
        servingsOf(json.recipeYield ?? json.recipe_yield),
      confidence: 'medium',
    },
    prepMin: durationMinutes(json.prepTime ?? json.prep_time),
    cookMin: durationMinutes(json.performTime ?? json.perform_time ?? json.cookTime),
    tags: [...names(json.tags), ...names(json.recipeCategory ?? json.recipe_category)].slice(0, 20),
    ingredients: rowsFromLines(lines),
    steps: stepsFrom(steps),
    notes: notes.filter(Boolean).join('\n\n') || null,
    source: {
      kind: 'text',
      url: sourceUrl(json.orgURL ?? json.org_url),
      name: 'Mealie',
    },
  });
}

/** Which app wrote this recipe object, by the fields only that app uses. */
export function detectApp(json: Json): 'paprika' | 'mealie' | null {
  if (!isRecord(json)) return null;
  if ('recipeIngredient' in json || 'recipe_ingredient' in json || 'recipeInstructions' in json)
    return 'mealie';
  if (typeof json.ingredients === 'string' || typeof json.directions === 'string') return 'paprika';
  return null;
}

export function exportedToDraft(json: Json): DraftRecipe | null {
  const app = detectApp(json);
  return app === 'paprika' ? paprikaToDraft(json) : app === 'mealie' ? mealieToDraft(json) : null;
}

export type ExportRead = {
  drafts: DraftRecipe[];
  /** Files or recipes that were not understood. */
  skipped: number;
};

const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b;
const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function parseJson(text: string): Json | undefined {
  try {
    return JSON.parse(text) as Json;
  } catch {
    return undefined;
  }
}

/** Recipe objects inside parsed JSON: one object, a list, or `{ recipes: [...] }`. */
function recipeObjects(json: Json): Json[] {
  if (Array.isArray(json)) return json;
  if (isRecord(json) && Array.isArray(json.recipes)) return json.recipes;
  return [json];
}

/** Reads the bytes of a file exported by Paprika or Mealie. */
export async function readRecipeExport(bytes: Uint8Array): Promise<ExportRead> {
  const objects: Json[] = [];
  let skipped = 0;
  const take = (text: string) => {
    const json = parseJson(text);
    if (json === undefined) skipped += 1;
    else objects.push(...recipeObjects(json));
  };
  if (isZip(bytes)) {
    const zip = await JSZip.loadAsync(bytes);
    for (const entry of Object.values(zip.files)) {
      if (entry.dir) continue;
      // One damaged recipe must not cost the others.
      try {
        const inner = await entry.async('uint8array');
        if (isGzip(inner)) take(pako.ungzip(inner, { to: 'string' }));
        else if (/\.json$/i.test(entry.name)) take(decode(inner));
      } catch {
        skipped += 1;
      }
    }
  } else if (isGzip(bytes)) {
    try {
      take(pako.ungzip(bytes, { to: 'string' }));
    } catch {
      skipped += 1;
    }
  } else {
    take(decode(bytes));
  }
  const drafts: DraftRecipe[] = [];
  for (const object of objects) {
    const draft = exportedToDraft(object);
    if (draft) drafts.push(draft);
    else skipped += 1;
  }
  return { drafts, skipped };
}
