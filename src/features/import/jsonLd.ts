// Website import, level 1 (docs/PLAN.md 6.1): most recipe sites embed a machine-readable
// copy of the recipe (schema.org `Recipe` as JSON-LD). Reading it is exact and needs no
// AI. Pure: page text in, draft out. Pages without it go to the AI reader (Phase 3.5).
//
// Only zod and relative imports, so the Supabase Edge Function (Deno) can use this file.
import { parseDraft, type DraftRecipe, type DraftRecipeInput } from './draft';
import { parseIngredientLine } from './ingredientLine';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

/** Question texts in the user's language; the app passes them in from i18n. */
export type DraftQuestions = {
  /** "2-3 EL Mehl": which amount? */
  quantityRange: (line: string) => string;
};

export type JsonLdResult =
  { ok: true; draft: DraftRecipe } | { ok: false; reason: 'no_recipe' | 'invalid'; error?: string };

const SCRIPT =
  /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(text: string): Json | undefined {
  const body = text.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').trim();
  try {
    return JSON.parse(body) as Json;
  } catch {
    // Some sites put raw line breaks inside strings; JSON does not allow them.
    try {
      return JSON.parse(body.replace(/[\u0000-\u001f]+/g, ' ')) as Json;
    } catch {
      return undefined;
    }
  }
}

/** Every JSON-LD block of the page that parses. Broken blocks are skipped. */
export function jsonLdBlocks(html: string): Json[] {
  const blocks: Json[] = [];
  for (const match of html.matchAll(SCRIPT)) {
    const json = parseJson(match[1] ?? '');
    if (json !== undefined) blocks.push(json);
  }
  return blocks;
}

/** Language from `<html lang="de-DE">`. */
export function pageLanguage(html: string): string | null {
  return /<html\b[^>]*\blang\s*=\s*["']?([a-zA-Z-]+)/i.exec(html)?.[1] ?? null;
}

/** All objects in the blocks, through arrays, `@graph`, `mainEntity` and nesting. */
function nodes(blocks: readonly Json[]): JsonObject[] {
  const found: JsonObject[] = [];
  const visit = (value: Json | undefined, depth: number) => {
    if (depth > 6 || value === undefined) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (!isObject(value)) return;
    found.push(value);
    for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
      visit(value[key], depth + 1);
    }
  };
  for (const block of blocks) visit(block, 0);
  return found;
}

function hasType(node: JsonObject, type: string): boolean {
  const value = node['@type'];
  const types = Array.isArray(value) ? value : [value];
  return types.some((item) => typeof item === 'string' && item.replace(/^.*[/:]/, '') === type);
}

/** Follows `{"@id": ...}` references to the full node (Chefkoch puts author and image in `@graph`). */
function resolver(all: readonly JsonObject[]) {
  const byId = new Map<string, JsonObject>();
  for (const node of all) {
    const id = node['@id'];
    if (typeof id === 'string' && Object.keys(node).length > 1 && !byId.has(id)) byId.set(id, node);
  }
  return (value: Json | undefined): Json | undefined => {
    if (isObject(value) && typeof value['@id'] === 'string' && Object.keys(value).length === 1) {
      return byId.get(value['@id']) ?? value;
    }
    return value;
  };
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  deg: '°',
  ndash: '–',
  mdash: '-',
  hellip: '...',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ograve: 'ò',
  ugrave: 'ù',
  igrave: 'ì',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (whole, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      return String.fromCodePoint(parseInt(code.slice(2), 16));
    }
    if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)));
    return ENTITIES[code] ?? whole;
  });
}

/** Plain text: tags removed, entities decoded, spaces collapsed, glued sentences split. */
export function plainText(value: string): string {
  return decodeEntities(value.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/([a-zàèéìòù])\.([A-ZÀÈÉÌÒÙÄÖÜ])/g, '$1. $2')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n+ */g, '\n')
    .trim();
}

function textOf(value: Json | undefined): string | null {
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') return null;
  const text = plainText(value).replace(/\s+/g, ' ');
  return text || null;
}

function firstText(value: Json | undefined): string | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = textOf(item);
      if (text) return text;
    }
    return null;
  }
  return textOf(value);
}

/** Names of a person, organisation or list of them: "Angela Nilsen". */
function names(value: Json | undefined, resolve: ReturnType<typeof resolver>): string | null {
  const list = Array.isArray(value) ? value : [value];
  const found = list.flatMap((item) => {
    const node = resolve(item);
    if (typeof node === 'string') return [plainText(node)];
    return isObject(node) ? [textOf(node.name)].filter((name): name is string => !!name) : [];
  });
  return found.length ? [...new Set(found)].join(', ') : null;
}

function imageUrl(value: Json | undefined, resolve: ReturnType<typeof resolver>): string | null {
  const node = resolve(Array.isArray(value) ? value[0] : value);
  const url =
    typeof node === 'string' ? node : isObject(node) ? (node.url ?? node.contentUrl) : null;
  return typeof url === 'string' && /^https?:\/\//.test(url) ? url : null;
}

/** ISO 8601 duration to whole minutes: "PT1H30M" -> 90, "P0DT0H20M" -> 20. */
export function isoMinutes(value: Json | undefined): number | null {
  if (typeof value !== 'string') return null;
  const match =
    /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  const total =
    Number(days ?? 0) * 1440 +
    Number(hours ?? 0) * 60 +
    Number(minutes ?? 0) +
    Number(seconds ?? 0) / 60;
  const rounded = Math.round(total);
  return rounded > 0 && rounded <= 7 * 24 * 60 ? rounded : null;
}

/** Words that say a yield is people: "4 Personen", "8 persone", "serves 4". */
const PEOPLE =
  /\b(?:portion(?:en)?|personen|person|persone|persona|porzioni|porzione|servings?|serves|people|persons?)\b/i;

/** `recipeYield` is a number, text or list: 4, "8 persone", ["1", "1 Portionen"], "1 loaf". */
function readYield(value: Json | undefined): {
  servings: DraftRecipeInput['servings'];
  yieldNote: string | null;
} {
  const items = (Array.isArray(value) ? value : [value])
    .map((item) =>
      typeof item === 'number' ? String(item) : typeof item === 'string' ? plainText(item) : '',
    )
    .filter(Boolean);
  const people =
    items.find((item) => PEOPLE.test(item)) ?? items.find((item) => /^\d+$/.test(item));
  const number = people ? Number(/\d+(?:[.,]\d+)?/.exec(people)?.[0]?.replace(',', '.')) : NaN;
  if (Number.isFinite(number) && number > 0 && number <= 1000) {
    return { servings: { value: number, confidence: 'high' }, yieldNote: null };
  }
  const note = items[0] ?? null;
  return { servings: { value: null, confidence: 'low' }, yieldNote: note };
}

/** "4 cookies" from the page's nutrition facts. "1 serving" or "100 g" explains nothing. */
function readServingSize(nutrition: Json | undefined): string | null {
  const facts = Array.isArray(nutrition) ? nutrition[0] : nutrition;
  if (typeof facts !== 'object' || facts === null || Array.isArray(facts)) return null;
  const size = textOf(facts.servingSize);
  if (!size || size.length > 60 || !/\p{L}/u.test(size)) return null;
  const onlyCounts = /^[\d\s.,]*\p{L}+$/u.test(size) && PEOPLE.test(size);
  return onlyCounts || /^100\s*(?:g|ml)\b/i.test(size) ? null : size;
}

/** Recipe categories and keywords: a list or comma-separated text. */
function list(value: Json | undefined): string[] {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item) =>
    typeof item === 'string'
      ? plainText(item)
          .split(/\s*[,;]\s*/)
          .filter(Boolean)
      : [],
  );
}

type StepDraft = NonNullable<DraftRecipeInput['steps']>[number];

/** Minutes and °C when a step names exactly one of each: "ca. 30 Minuten backen", "bei 180 °C". */
export function stepNumbers(text: string): {
  durationMin: number | null;
  temperatureC: number | null;
} {
  const durations = [
    ...text.matchAll(
      /(\d+)(?:\s*(?:-|–|bis|o|or|to)\s*(\d+))?\s*(Minuten|Min\.?|minuti|minuto|minutes?|mins?|Stunden?|Std\.?|ore|ora|hours?|hrs?)\b/gi,
    ),
  ];
  let durationMin: number | null = null;
  if (durations.length === 1 && durations[0]) {
    const [, low, , unit = ''] = durations[0];
    const hours = /^(?:stunde|std|ore|ora|hour|hr)/i.test(unit);
    durationMin = Number(low) * (hours ? 60 : 1);
  }
  const temperatures = [
    ...text.matchAll(/(\d{2,3})(?:\s*[-–]\s*\d{2,3})?\s*(?:°\s*C?|Grad|gradi)/gi),
  ];
  const temperature = temperatures.length === 1 ? Number(temperatures[0]?.[1]) : NaN;
  return {
    durationMin: durationMin && durationMin <= 7 * 24 * 60 ? durationMin : null,
    temperatureC: temperature >= 30 && temperature <= 400 ? temperature : null,
  };
}

/** Section names that only say "method": no need to repeat them in the step. */
const GENERIC_SECTION =
  /^(?:zubereitung|anleitung|preparazione|procedimento|method|instructions|directions|steps?)$/i;

function readSteps(
  value: Json | undefined,
  resolve: ReturnType<typeof resolver>,
  clean: (text: string) => string,
): StepDraft[] {
  const steps: StepDraft[] = [];
  const add = (raw: string, image: string | null, section: string | null) => {
    const text = clean(plainText(raw).replace(/\s+/g, ' '));
    if (!text) return;
    const labelled = section && !GENERIC_SECTION.test(section) ? `${section}: ${text}` : text;
    steps.push({ text: labelled, imageUrls: image ? [image] : [], ...stepNumbers(text) });
  };
  const visit = (item: Json | undefined, section: string | null, depth: number) => {
    if (depth > 4 || item === undefined || item === null) return;
    const node = resolve(item);
    if (typeof node === 'string') {
      // One block of text: a step per line (sites that write the method as paragraphs).
      for (const line of plainText(node).split('\n'))
        add(line.replace(/^\d+[.)]\s+/, ''), null, section);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child) => visit(child, section, depth + 1));
      return;
    }
    if (!isObject(node)) return;
    if (hasType(node, 'HowToSection') || (node.itemListElement && !node.text)) {
      const name = textOf(node.name);
      const children = Array.isArray(node.itemListElement)
        ? node.itemListElement
        : [node.itemListElement];
      children.forEach((child, index) => visit(child, index === 0 ? name : null, depth + 1));
      return;
    }
    const text =
      typeof node.text === 'string' ? node.text : typeof node.name === 'string' ? node.name : '';
    add(text, imageUrl(node.image, resolve), section);
  };
  visit(value, null, 0);
  return steps.slice(0, 100);
}

/**
 * GialloZafferano numbers its step photos inside the text: "tagliatelo a fette 1 e poi
 * a striscioline 2 3 ." The numbers point to photos the import does not have.
 */
function photoNumberCleaner(host: string | null): (text: string) => string {
  if (!host || !/(^|\.)giallozafferano\.it$/.test(host)) return (text) => text;
  return (text) =>
    text
      .replace(/(\s\d{1,2})+(?=\s*[.,;:]|\s+(?:e|ed|poi)\s|\s*$)/g, '')
      .replace(/\s+([.,;:])/g, '$1')
      .trim();
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\/([^/:?#]+)/i.exec(url)?.[1]?.toLowerCase() ?? null;
}

function toLanguage(code: string | null): DraftRecipeInput['language'] {
  const base = code?.slice(0, 2).toLowerCase();
  return base === 'de' || base === 'en' || base === 'it' ? base : 'other';
}

type Options = {
  /** The address the user gave; used when the page names no canonical one. */
  url: string;
  questions: DraftQuestions;
};

/** The recipe in the page, as a draft for the review flow. */
export function jsonLdToDraft(html: string, { url, questions }: Options): JsonLdResult {
  const all = nodes(jsonLdBlocks(html));
  const recipe = all.find((node) => hasType(node, 'Recipe'));
  if (!recipe) return { ok: false, reason: 'no_recipe' };
  const resolve = resolver(all);

  const canonical =
    typeof recipe.url === 'string' && /^https?:\/\//.test(recipe.url) ? recipe.url : url;
  const host = hostOf(canonical);
  const site = all.find((node) => hasType(node, 'WebSite') || hasType(node, 'Organization'));
  const publisher = resolve(recipe.publisher);

  const uncertainties: NonNullable<DraftRecipeInput['uncertainties']> = [];
  let group: string | null = null;
  const ingredients: NonNullable<DraftRecipeInput['ingredients']> = [];
  const lines = recipe.recipeIngredient ?? recipe.ingredients;
  for (const item of Array.isArray(lines) ? lines : [lines]) {
    const raw = typeof item === 'string' ? plainText(item).replace(/\s+/g, ' ') : '';
    if (!raw) continue;
    // "Für den Teig:" heads the lines below it.
    if (/:$/.test(raw) && raw.length <= 60 && !/\d/.test(raw)) {
      group = raw.slice(0, -1).trim();
      continue;
    }
    const line = parseIngredientLine(raw);
    const index = ingredients.length;
    if (line.quantityMax !== null && uncertainties.length < 30) {
      uncertainties.push({
        id: `range-${index}`,
        field: `ingredients.${index}.quantity`,
        question: questions.quantityRange(line.rawText),
        options: [String(line.quantity), String(line.quantityMax)],
        suggested: String(line.quantity),
      });
    }
    ingredients.push({
      rawText: line.rawText,
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      unitText: line.unitText,
      preparation: line.preparation,
      groupLabel: group,
      optional: line.optional,
      confidence: line.quantityMax !== null ? 'medium' : 'high',
    });
    if (ingredients.length >= 200) break;
  }

  const { servings, yieldNote } = readYield(recipe.recipeYield);
  const prep = isoMinutes(recipe.prepTime);
  const cook = isoMinutes(recipe.cookTime);
  const total = isoMinutes(recipe.totalTime);
  const title = firstText(recipe.name) ?? firstText(recipe.headline);
  const draft: DraftRecipeInput = {
    title: { value: title ?? '', confidence: 'high' },
    description: textOf(recipe.description),
    language: toLanguage(
      (typeof recipe.inLanguage === 'string' ? recipe.inLanguage : null) ?? pageLanguage(html),
    ),
    servings,
    yieldNote,
    servingSize: readServingSize(recipe.nutrition),
    // Only a total: it counts as preparation, so the recipe still shows the right total time.
    prepMin: prep ?? (cook === null ? total : total !== null && total > cook ? total - cook : null),
    cookMin: cook,
    // Every part, comma-separated: the app picks the first it knows ("Dinner, Main course").
    cuisine: list(recipe.recipeCuisine).join(', ') || null,
    course: list(recipe.recipeCategory).join(', ') || null,
    tags: [...new Set(list(recipe.keywords))]
      .filter((tag) => tag.length <= 40 && tag.toLocaleLowerCase() !== title?.toLocaleLowerCase())
      .slice(0, 20),
    ingredients,
    steps: readSteps(recipe.recipeInstructions, resolve, photoNumberCleaner(host)),
    imageUrl: imageUrl(recipe.image, resolve),
    source: {
      kind: 'url',
      url: canonical,
      name:
        names(publisher, resolve) ??
        (site ? textOf(site.name) : null) ??
        host?.replace(/^www\./, '') ??
        null,
      author: names(recipe.author, resolve),
      license: textOf(recipe.license),
    },
    uncertainties,
  };

  const parsed = parseDraft(draft);
  return parsed.ok
    ? { ok: true, draft: parsed.draft }
    : { ok: false, reason: 'invalid', error: parsed.error };
}
