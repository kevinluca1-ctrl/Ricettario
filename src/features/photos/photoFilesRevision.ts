import { useSyncExternalStore } from 'react';

// A counter that goes up whenever photo files change underneath screens that stay open,
// for example after a backup restore. Images and the thumbnail backfill use it to load
// again: the same file path can point to a file that was missing before.
let revision = 0;
const listeners = new Set<() => void>();

export function photoFilesChanged(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePhotoFilesRevision(): number {
  return useSyncExternalStore(subscribe, () => revision);
}
