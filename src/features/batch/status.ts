// What the reader does right now, for the screens; and their way to ask it to go on at once.
import { useSyncExternalStore } from 'react';

import type { ReaderState } from './reader';

const IDLE: ReaderState = { reading: null, paused: null };
let state = IDLE;
let readNow: (() => void) | null = null;
const listeners = new Set<() => void>();

export function setReaderState(next: ReaderState = IDLE): void {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReaderState(): ReaderState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

export function onReadNow(start: () => void): () => void {
  readNow = start;
  return () => {
    if (readNow === start) readNow = null;
  };
}

export const askToRead = (): void => readNow?.();
