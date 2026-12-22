// The first steps, done for real and not shown on pictures: each chapter ends with something of
// the user's own in the app. Which step comes next is worked out from what is true right now, so
// someone who takes another way, or goes back, is told the right thing again. Pure.
export type GuideFacts = {
  path: string;
  /** Totals now, and when the chapter was started. */
  recipes: number;
  stock: number;
  shopping: number;
  ticked: number;
  base: { recipes: number; stock: number; shopping: number; ticked: number };
  /** The open recipe form; null when none is open. */
  form: { title: boolean; ingredients: number; steps: number } | null;
  /** Which half of the pantry is shown. */
  shoppingOpen: boolean;
  /** Steps gone through in cooking mode. */
  cookStep: number;
  /** Cooking mode shows the last step of the recipe. */
  cookEnd: boolean;
  /** A backup was made by hand, or the automatic one is on. */
  exported: boolean;
  automatic: boolean;
};

type Step = { key: string; done: (facts: GuideFacts) => boolean };
type Chapter = {
  icon: string;
  /** Where it starts, for "Take me there". */
  start: '/' | '/pantry' | '/settings/data';
  steps: readonly Step[];
};

const added = (what: 'recipes' | 'stock' | 'shopping' | 'ticked') => (facts: GuideFacts) =>
  facts[what] > facts.base[what];
const newRecipe = added('recipes');
/** A page of one recipe, not of a new one. */
export const onRecipe = (path: string) => /^\/recipe\/(?!new$|import$|recognize$)[^/]+$/.test(path);
const onCook = (path: string) => /^\/recipe\/[^/]+\/cook$/.test(path);

export const CHAPTERS = {
  recipe: {
    icon: 'book-plus-outline',
    start: '/',
    steps: [
      {
        key: 'plus',
        done: (f) => newRecipe(f) || f.form !== null || /^\/recipe\/(new|import)$/.test(f.path),
      },
      { key: 'write', done: (f) => newRecipe(f) || f.form !== null },
      { key: 'name', done: (f) => newRecipe(f) || !!f.form?.title },
      { key: 'ingredient', done: (f) => newRecipe(f) || (f.form?.ingredients ?? 0) > 0 },
      { key: 'step', done: (f) => newRecipe(f) || (f.form?.steps ?? 0) > 0 },
      { key: 'save', done: newRecipe },
    ],
  },
  cook: {
    icon: 'chef-hat',
    start: '/',
    steps: [
      { key: 'open', done: (f) => onRecipe(f.path) || onCook(f.path) },
      { key: 'start', done: (f) => onCook(f.path) },
      { key: 'next', done: (f) => onCook(f.path) && (f.cookStep > 0 || f.cookEnd) },
    ],
  },
  pantry: {
    icon: 'fridge-outline',
    start: '/pantry',
    steps: [
      { key: 'open', done: (f) => added('stock')(f) || f.path === '/pantry' },
      { key: 'add', done: added('stock') },
    ],
  },
  shopping: {
    icon: 'cart-outline',
    start: '/pantry',
    steps: [
      { key: 'open', done: (f) => f.path === '/pantry' && f.shoppingOpen },
      { key: 'add', done: added('shopping') },
      { key: 'tick', done: added('ticked') },
    ],
  },
  backup: {
    icon: 'cloud-upload-outline',
    start: '/settings/data',
    steps: [
      { key: 'open', done: (f) => f.path === '/settings/data' },
      { key: 'make', done: (f) => f.exported || f.automatic },
    ],
  },
} as const satisfies Record<string, Chapter>;

export type ChapterId = keyof typeof CHAPTERS;
export const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[];
export type StepKey<C extends ChapterId = ChapterId> = C extends ChapterId
  ? (typeof CHAPTERS)[C]['steps'][number]['key']
  : never;

/** Position of the step to do now; the number of steps when the chapter is finished. */
export function currentStep(chapter: ChapterId, facts: GuideFacts): number {
  const steps: readonly Step[] = CHAPTERS[chapter].steps;
  const index = steps.findIndex((step) => !step.done(facts));
  return index === -1 ? steps.length : index;
}

/** The next chapter that is not done yet, after this one and then from the start. */
export function nextChapter(after: ChapterId, done: readonly string[]): ChapterId | null {
  const at = CHAPTER_IDS.indexOf(after);
  const order = [...CHAPTER_IDS.slice(at + 1), ...CHAPTER_IDS.slice(0, at)];
  return order.find((id) => !done.includes(id)) ?? null;
}
