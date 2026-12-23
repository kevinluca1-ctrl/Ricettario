// Where the guide stands. A small store outside React's tree, because hints also stand in
// dialogs, and Paper draws those outside the providers of the app.
import { useEffect, useSyncExternalStore } from 'react';

import {
  chapterOf,
  type ChapterId,
  type GuideFacts,
  type ScreenFacts,
  type StepId,
} from './chapters';

type State = {
  chapter: ChapterId | null;
  /** Totals when the chapter was started; the host fills them in. */
  base: GuideFacts['base'] | null;
  /** The step to do now; null when nothing is guided or the chapter is finished. */
  step: string | null;
  skipped: readonly string[];
  /** Stays finished when the user moves on to another screen. */
  finished: boolean;
  screen: ScreenFacts;
};

const NOTHING_OPEN: ScreenFacts = {
  form: null,
  title: '',
  dialog: null,
  dialogText: '',
  dialogAmount: '',
  dialogPicked: false,
  dialogPhotos: 0,
  menu: null,
  start: null,
  startName: '',
  startText: '',
  shoppingOpen: false,
  listed: false,
  cookStep: 0,
  cookEnd: false,
  exported: false,
  automatic: false,
  aiFilled: false,
};
/** Typed texts count once the user pauses, so the next hint does not come after two letters. */
const TYPED: ReadonlySet<keyof ScreenFacts> = new Set([
  'title',
  'dialogText',
  'dialogAmount',
  'startName',
  'startText',
]);
const PAUSE = 900;

const NOT_GUIDED = { chapter: null, base: null, step: null, skipped: [], finished: false } as const;
const IDLE: State = { ...NOT_GUIDED, screen: NOTHING_OPEN };

let state = IDLE;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => state;
const currentId = () => (state.chapter && state.step ? `${state.chapter}.${state.step}` : null);
const aiPaused = () => state.chapter !== null && !chapterOf(state.chapter).ai;

export const useGuide = () => useSyncExternalStore(subscribe, read, read);

export const startChapter = (chapter: ChapterId) => set({ ...NOT_GUIDED, chapter });
export const stopGuide = () => set(NOT_GUIDED);
export const setBase = (base: GuideFacts['base']) => set({ base });
export const setStep = (step: string | null) => {
  if (state.step !== step) set({ step });
};
export const skipStep = () => {
  if (state.step) set({ skipped: [...state.skipped, state.step] });
};
export const setFinished = () => set({ step: null, finished: true });
export const resetGuide = () => {
  state = IDLE;
};

/** A screen says what is going on in it; forgotten when it closes. */
export function useGuideFact<K extends keyof ScreenFacts>(key: K, value: ScreenFacts[K]) {
  const json = JSON.stringify(value);
  useEffect(() => {
    const tell = () => {
      if (JSON.stringify(state.screen[key]) === json) return;
      set({ screen: { ...state.screen, [key]: JSON.parse(json) as ScreenFacts[K] } });
    };
    if (!TYPED.has(key)) {
      tell();
      return;
    }
    const timer = setTimeout(tell, PAUSE);
    return () => clearTimeout(timer);
  }, [key, json]);
  useEffect(() => () => set({ screen: { ...state.screen, [key]: NOTHING_OPEN[key] } }), [key]);
}

/** The step the guide waits for right now, if it is one of these. */
export function useCurrentStep(at: StepId | readonly StepId[]): StepId | null {
  const now = useSyncExternalStore(subscribe, currentId, currentId);
  return (typeof at === 'string' ? [at] : at).find((id) => id === now) ?? null;
}

/**
 * The lessons about the basics are done without the AI: its offers stay away until the lesson
 * is over, so nothing distracts and nobody needs an account.
 */
export const useAiPaused = () => useSyncExternalStore(subscribe, aiPaused, aiPaused);
