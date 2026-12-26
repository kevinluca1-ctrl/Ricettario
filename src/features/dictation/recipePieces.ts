// A dictated recipe taken apart into what was said and what the AI added (ADR-0020). Every value
// is a piece; a piece whose words are not in the transcript is an addition and stays out of the
// recipe until the user takes it. Pure.
import type { DictatedRecipe, QuotedField } from '@/features/import/ai/dictateRecipe';
import { draftRecipeSchema, type DraftRecipe } from '@/features/import/draft';
import type { Language } from '@/i18n/languages';

import { amountWasSaid, minutesWereSaid, nameWasSaid, unsaidNumbers, wasSaid } from './said';

export const PIECE_AREAS = ['details', 'ingredients', 'steps'] as const;
export type PieceArea = (typeof PIECE_AREAS)[number];

export type PieceKind =
  | QuotedField
  | 'tag'
  | 'theme'
  | 'appliance'
  | 'group'
  | 'ingredient'
  | 'amount'
  | 'preparation'
  | 'step'
  | 'wording'
  | 'duration'
  | 'temperature';

export type Piece = {
  key: string;
  area: PieceArea;
  kind: PieceKind;
  said: boolean;
  /** The words it came from, for what was said. */
  heard: string | null;
  /** Position in the answer: item of a group, step, tag. */
  at: readonly number[];
};

const NUMBERS = ['servings', 'prepMin', 'cookMin', 'restMin'] as const;
const DETAILS: readonly QuotedField[] = [
  'title',
  'description',
  'servings',
  'yieldNote',
  'servingSize',
  'prepMin',
  'cookMin',
  'restMin',
  'difficulty',
  'cuisine',
  'course',
  'origin',
  'localDishName',
  'notes',
  'goodToKnow',
];

export function recipePieces(recipe: DictatedRecipe, transcript: string): Piece[] {
  const pieces: Piece[] = [];
  const add = (
    area: PieceArea,
    kind: PieceKind,
    key: string,
    said: boolean,
    heard: string | null = null,
    at: readonly number[] = [],
  ) => pieces.push({ area, kind, key, said, heard: said ? heard : null, at });

  for (const field of DETAILS) {
    const value = recipe[field];
    if (value === null) continue;
    const heard = recipe.heard[field] ?? null;
    let said = wasSaid(heard, transcript);
    if (said && (NUMBERS as readonly string[]).includes(field)) {
      said =
        field === 'servings'
          ? amountWasSaid(Number(value), heard ?? '')
          : minutesWereSaid(Number(value), heard ?? '');
    }
    if (field === 'title') said ||= nameWasSaid(recipe.title, transcript);
    add('details', field, field, said, heard);
  }
  const names = (kind: 'tag' | 'theme' | 'appliance', list: readonly string[]) =>
    list.forEach((name, index) =>
      add('details', kind, `${kind}:${index}`, nameWasSaid(name, transcript), null, [index]),
    );
  names('tag', recipe.tags);
  names('theme', recipe.themes);
  names('appliance', recipe.appliances);

  recipe.ingredientGroups.forEach((group, g) => {
    if (group.label !== null) {
      add('ingredients', 'group', `group:${g}`, nameWasSaid(group.label, transcript), null, [g]);
    }
    group.items.forEach((item, i) => {
      const key = `item:${g}:${i}`;
      const said = wasSaid(item.heard, transcript) || nameWasSaid(item.name, transcript);
      const words = item.heardAmount ?? '';
      const amountSaid =
        wasSaid(words, transcript) &&
        (item.quantity === null || amountWasSaid(item.quantity, words));
      add('ingredients', 'ingredient', key, said, amountSaid ? words : item.heard, [g, i]);
      // An added ingredient is taken or left as a whole.
      if (!said) return;
      if (item.quantity !== null || item.unitText !== null || item.unit !== null) {
        add('ingredients', 'amount', `${key}:amount`, amountSaid, words, [g, i]);
      }
      if (item.preparation !== null) {
        const ready = nameWasSaid(item.preparation, transcript);
        add('ingredients', 'preparation', `${key}:preparation`, ready, null, [g, i]);
      }
    });
  });

  recipe.steps.forEach((step, s) => {
    const key = `step:${s}`;
    const said = wasSaid(step.heard, transcript);
    add('steps', 'step', key, said, step.heard, [s]);
    if (!said) return;
    const heard = step.heard ?? '';
    // The step was told, but its text names a number that was not: the user's words stand, and
    // the AI's wording is offered.
    if (unsaidNumbers(step.text, transcript).length > 0) {
      add('steps', 'wording', `${key}:wording`, false, null, [s]);
    }
    if (step.durationMin !== null) {
      const timed = minutesWereSaid(step.durationMin, heard);
      add('steps', 'duration', `${key}:duration`, timed, heard, [s]);
    }
    if (step.temperatureC !== null) {
      const hot = amountWasSaid(step.temperatureC, heard);
      add('steps', 'temperature', `${key}:temperature`, hot, heard, [s]);
    }
  });
  return pieces;
}

const sentence = (text: string): string => {
  const clean = text.trim();
  const start = clean.charAt(0).toUpperCase() + clean.slice(1);
  return /[.!?]$/.test(start) ? start : `${start}.`;
};

/** The text of a step while its wording is not taken over: the words as spoken. */
export const spokenStep = (step: DictatedRecipe['steps'][number]): string =>
  sentence(step.heard ?? step.text);

/** Stands for the title while the user has not taken the one the AI made up. */
export const NO_TITLE = '-';

/** The recipe from what was said and the additions the user took. */
export function dictatedDraft(
  recipe: DictatedRecipe,
  pieces: readonly Piece[],
  taken: ReadonlySet<string>,
  options: { language: Language; sourceName: string },
): DraftRecipe {
  const known = new Map(pieces.map((piece) => [piece.key, piece]));
  const has = (key: string) => (known.get(key)?.said ?? false) || taken.has(key);
  const field = <K extends QuotedField>(key: K) => (has(key) ? recipe[key] : null);
  const list = (kind: string, all: readonly string[]) =>
    all.filter((_, index) => has(`${kind}:${index}`));
  const servings = field('servings');
  const origin = field('origin');

  const ingredients = recipe.ingredientGroups
    .map((group, g) => ({ group, g, label: has(`group:${g}`) ? group.label : null }))
    // In the form a line belongs to the heading above it: lines without one go first.
    .sort((a, b) => Number(a.label !== null) - Number(b.label !== null))
    .flatMap(({ group, g, label }) =>
      group.items.flatMap((item, i) => {
        const key = `item:${g}:${i}`;
        if (!has(key)) return [];
        const added = !known.get(key)?.said;
        const amount = added || has(`${key}:amount`);
        const quantity = amount ? item.quantity : null;
        const unit = amount ? item.unit : null;
        const unitText = amount ? item.unitText : null;
        return [
          {
            rawText: [quantity, unit ?? unitText, item.name].filter(Boolean).join(' '),
            name: item.name,
            quantity,
            unit,
            unitText,
            preparation: added || has(`${key}:preparation`) ? item.preparation : null,
            groupLabel: label,
            optional: item.optional,
          },
        ];
      }),
    );

  const steps = recipe.steps.flatMap((step, s) => {
    const key = `step:${s}`;
    if (!has(key)) return [];
    const added = !known.get(key)?.said;
    const spoken = known.has(`${key}:wording`) && !has(`${key}:wording`);
    return [
      {
        text: spoken ? spokenStep(step) : step.text,
        durationMin: added || has(`${key}:duration`) ? step.durationMin : null,
        temperatureC: added || has(`${key}:temperature`) ? step.temperatureC : null,
      },
    ];
  });

  return draftRecipeSchema.parse({
    title: { value: field('title') ?? NO_TITLE, confidence: 'high' },
    description: field('description'),
    language: options.language,
    servings: { value: servings, confidence: servings === null ? 'low' : 'high' },
    yieldNote: field('yieldNote'),
    servingSize: field('servingSize'),
    prepMin: field('prepMin'),
    cookMin: field('cookMin'),
    restMin: field('restMin'),
    difficulty: field('difficulty'),
    cuisine: field('cuisine'),
    course: field('course'),
    tags: list('tag', recipe.tags),
    themes: list('theme', recipe.themes),
    ingredients,
    steps,
    appliances: list('appliance', recipe.appliances),
    notes: field('notes'),
    goodToKnow: field('goodToKnow'),
    localDishName: field('localDishName'),
    origin: origin && { ...origin, confidence: 'high' },
    source: { kind: 'text', name: options.sourceName },
  });
}
