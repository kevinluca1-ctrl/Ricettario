// The first steps, done for real and not shown on pictures: each lesson goes through one simple
// example in the app. Which step comes next is worked out from what is true right now, so
// someone who takes another way, or goes back, is told the right thing again. Pure.
import type { Href } from 'expo-router';

type Totals = { recipes: number; stock: number; shopping: number; ticked: number };

/** What the open screens say about themselves (useGuideFact). */
export type ScreenFacts = {
  /** The open recipe form; null when none is open. */
  form: { ingredients: number; steps: number } | null;
  title: string;
  /** The open window for one ingredient, step or stock item, and what is typed in it. */
  dialog: 'ingredient' | 'step' | 'stock' | null;
  dialogText: string;
  dialogAmount: string;
  /** A food of the list was chosen for the name. */
  dialogPicked: boolean;
  dialogPhotos: number;
  /** The open menu. */
  menu: 'stock' | 'recipe' | null;
  /** The start of a new recipe: the opened way, or the questions of an import. */
  start: string | null;
  startName: string;
  startText: string;
  /** Which half of the pantry is shown. */
  shoppingOpen: boolean;
  /** Something was written on the list. */
  listed: boolean;
  /** Steps gone through in cooking mode. */
  cookStep: number;
  /** Cooking mode shows the last step of the recipe. */
  cookEnd: boolean;
  /** A backup was made by hand, or the automatic one is on. */
  exported: boolean;
  automatic: boolean;
  /** The AI has filled in the open form. */
  aiFilled: boolean;
};

export type GuideFacts = ScreenFacts &
  Totals & {
    path: string;
    signedIn: boolean;
    /** Totals when the lesson was started. */
    base: Totals;
    /** Optional steps the user passed over. */
    skipped: readonly string[];
  };

type Place = '/' | '/pantry' | '/settings/data' | '/settings/online';
type Step = {
  key: string;
  done: (facts: GuideFacts) => boolean;
  /** Where the step is done, for "Take me there" from anywhere else. */
  at?: Place;
  optional?: true;
};
type Chapter = {
  icon: string;
  start: Place & Href;
  /** Lessons about the AI. In all others the AI keeps quiet. */
  ai?: true;
  steps: readonly Step[];
};

const added = (what: keyof Totals) => (facts: GuideFacts) => facts[what] > facts.base[what];
const saved = added('recipes');
const stocked = added('stock');
const typed = (text: string, length = 2) => text.trim().length >= length;

/** A page of one recipe, not of a new one. */
export const onRecipe = (path: string) => /^\/recipe\/(?!new$|import$|recognize$)[^/]+$/.test(path);
const onCook = (path: string) => /^\/recipe\/[^/]+\/cook$/.test(path);
const onEdit = (path: string) => /^\/recipe\/[^/]+\/edit$/.test(path);
const onNew = (path: string) => /^\/recipe\/(new|import)$/.test(path);

const ingredients = (f: GuideFacts) => (saved(f) ? Infinity : (f.form?.ingredients ?? 0));
const recipeSteps = (f: GuideFacts) => (saved(f) ? Infinity : (f.form?.steps ?? 0));
const formOpen = (f: GuideFacts) => saved(f) || f.form !== null;

const SIGN_IN = {
  key: 'signIn',
  at: '/settings/online',
  done: (f) => f.signedIn,
} as const satisfies Step;
const PLUS = {
  key: 'plus',
  at: '/',
  done: (f) => formOpen(f) || onNew(f.path),
} as const satisfies Step;

export const CHAPTERS = {
  recipe: {
    icon: 'book-plus-outline',
    start: '/',
    steps: [
      PLUS,
      { key: 'write', done: formOpen },
      { key: 'name', done: (f) => saved(f) || typed(f.title) },
      { key: 'ingredient', done: (f) => ingredients(f) > 0 || f.dialog === 'ingredient' },
      { key: 'ingredientName', done: (f) => ingredients(f) > 0 || typed(f.dialogText) },
      {
        key: 'ingredientPick',
        optional: true,
        done: (f) => ingredients(f) > 0 || f.dialogPicked || typed(f.dialogAmount, 1),
      },
      { key: 'ingredientAmount', done: (f) => ingredients(f) > 0 || typed(f.dialogAmount, 1) },
      { key: 'ingredientKeep', done: (f) => ingredients(f) > 0 },
      { key: 'more', optional: true, done: (f) => ingredients(f) > 1 },
      { key: 'step', done: (f) => recipeSteps(f) > 0 || f.dialog === 'step' },
      { key: 'stepText', done: (f) => recipeSteps(f) > 0 || typed(f.dialogText, 4) },
      {
        key: 'stepPhoto',
        optional: true,
        done: (f) => recipeSteps(f) > 0 || f.dialogPhotos > 0,
      },
      { key: 'stepKeep', done: (f) => recipeSteps(f) > 0 },
      { key: 'save', done: saved },
    ],
  },
  cook: {
    icon: 'chef-hat',
    start: '/',
    steps: [
      { key: 'open', at: '/', done: (f) => onRecipe(f.path) || onCook(f.path) },
      { key: 'start', done: (f) => onCook(f.path) },
      { key: 'next', done: (f) => onCook(f.path) && (f.cookStep > 0 || f.cookEnd) },
    ],
  },
  pantry: {
    icon: 'fridge-outline',
    start: '/pantry',
    steps: [
      { key: 'open', at: '/pantry', done: (f) => stocked(f) || f.path === '/pantry' },
      { key: 'add', done: (f) => stocked(f) || f.menu === 'stock' || f.dialog === 'stock' },
      { key: 'type', done: (f) => stocked(f) || f.dialog === 'stock' },
      { key: 'name', done: (f) => stocked(f) || typed(f.dialogText) },
      { key: 'amount', optional: true, done: (f) => stocked(f) || typed(f.dialogAmount, 1) },
      { key: 'keep', done: stocked },
    ],
  },
  shopping: {
    icon: 'cart-outline',
    start: '/pantry',
    steps: [
      { key: 'open', at: '/pantry', done: (f) => f.path === '/pantry' && f.shoppingOpen },
      // What is on the list already gets a larger amount, not a second line.
      { key: 'add', done: (f) => added('shopping')(f) || f.listed },
      { key: 'tick', done: added('ticked') },
    ],
  },
  backup: {
    icon: 'cloud-upload-outline',
    start: '/settings/data',
    steps: [
      { key: 'open', at: '/settings/data', done: (f) => f.path === '/settings/data' },
      { key: 'make', done: (f) => f.exported || f.automatic },
    ],
  },
  aiDraft: {
    icon: 'creation-outline',
    start: '/',
    ai: true,
    steps: [
      SIGN_IN,
      PLUS,
      { key: 'dish', done: (f) => formOpen(f) || typed(f.startName) },
      { key: 'draft', done: (f) => formOpen(f) || f.start === 'draft' },
      { key: 'compose', done: formOpen },
      { key: 'save', done: saved },
    ],
  },
  aiText: {
    icon: 'text-box-search-outline',
    start: '/',
    ai: true,
    steps: [
      SIGN_IN,
      PLUS,
      {
        key: 'link',
        done: (f) => formOpen(f) || f.start === 'link' || f.start === 'questions',
      },
      {
        key: 'paste',
        done: (f) => formOpen(f) || f.start === 'questions' || typed(f.startText, 40),
      },
      { key: 'read', done: (f) => formOpen(f) || f.start === 'questions' },
      { key: 'answer', done: formOpen },
      { key: 'save', done: saved },
    ],
  },
  aiFill: {
    icon: 'auto-fix',
    start: '/',
    ai: true,
    steps: [
      SIGN_IN,
      { key: 'open', at: '/', done: (f) => onRecipe(f.path) || onEdit(f.path) },
      { key: 'menu', done: (f) => f.menu === 'recipe' || onEdit(f.path) },
      { key: 'fill', done: (f) => f.aiFilled },
    ],
  },
} as const satisfies Record<string, Chapter>;

export type ChapterId = keyof typeof CHAPTERS;
/** One step of one lesson, as the screens name it: "recipe.plus". */
export type StepId = {
  [C in ChapterId]: `${C}.${(typeof CHAPTERS)[C]['steps'][number]['key']}`;
}[ChapterId];

export const chapterOf = (id: ChapterId): Chapter => CHAPTERS[id];
export const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[];
export const BASIC_IDS = CHAPTER_IDS.filter((id) => !chapterOf(id).ai);
export const AI_IDS = CHAPTER_IDS.filter((id) => chapterOf(id).ai);

/** Position of the step to do now; the number of steps when the lesson is finished. */
export function currentStep(chapter: ChapterId, facts: GuideFacts): number {
  const { steps } = chapterOf(chapter);
  const index = steps.findIndex((step) => !step.done(facts) && !facts.skipped.includes(step.key));
  return index === -1 ? steps.length : index;
}

/** The next lesson that is not done yet: first of the same kind (basics or AI), then the others. */
export function nextChapter(after: ChapterId, done: readonly string[]): ChapterId | null {
  const at = CHAPTER_IDS.indexOf(after);
  const order = [...CHAPTER_IDS.slice(at + 1), ...CHAPTER_IDS.slice(0, at)];
  const open = order.filter((id) => !done.includes(id));
  return open.find((id) => chapterOf(id).ai === chapterOf(after).ai) ?? open[0] ?? null;
}
