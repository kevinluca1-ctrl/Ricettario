// Where the guide stands. A small store outside React's tree, because hints also stand in
// dialogs, and Paper draws those outside the providers of the app.
import { useEffect, useSyncExternalStore } from 'react';

import type { ChapterId, GuideFacts, StepKey } from './chapters';

type Screen = Pick<
  GuideFacts,
  'form' | 'shoppingOpen' | 'cookStep' | 'cookEnd' | 'exported' | 'automatic'
>;
type State = {
  chapter: ChapterId | null;
  /** Totals when the chapter was started; the host fills them in. */
  base: GuideFacts['base'] | null;
  /** The step to do now; null when nothing is guided or the chapter is finished. */
  step: string | null;
  /** Stays finished when the user moves on to another screen. */
  finished: boolean;
  screen: Screen;
};

const NOTHING_OPEN: Screen = {
  form: null,
  shoppingOpen: false,
  cookStep: 0,
  cookEnd: false,
  exported: false,
  automatic: false,
};
const IDLE: State = {
  chapter: null,
  base: null,
  step: null,
  finished: false,
  screen: NOTHING_OPEN,
};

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

export const useGuide = () => useSyncExternalStore(subscribe, read, read);

export const startChapter = (chapter: ChapterId) =>
  set({ chapter, base: null, step: null, finished: false });
export const stopGuide = () => set({ chapter: null, base: null, step: null, finished: false });
export const setBase = (base: GuideFacts['base']) => set({ base });
export const setStep = (step: string | null) => {
  if (state.step !== step) set({ step });
};
export const setFinished = () => set({ step: null, finished: true });
export const resetGuide = () => {
  state = IDLE;
};

/** A screen says what is going on in it; forgotten when it closes. */
export function useGuideFact<K extends keyof Screen>(key: K, value: Screen[K]) {
  const json = JSON.stringify(value);
  useEffect(() => {
    set({ screen: { ...state.screen, [key]: JSON.parse(json) as Screen[K] } });
  }, [key, json]);
  useEffect(() => () => set({ screen: { ...state.screen, [key]: NOTHING_OPEN[key] } }), [key]);
}

/** Whether the guide waits for this step right now. */
export function useIsStep<C extends ChapterId>(chapter: C, step: StepKey<C>): boolean {
  const guide = useGuide();
  return guide.chapter === chapter && guide.step === step;
}
