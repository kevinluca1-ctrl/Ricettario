import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import {
  freePhotoFiles,
  getDraft,
  keepDraft,
  removeDraft,
  withoutGone,
} from '@/db/repositories/drafts';
import type { DraftKind } from '@/db/schema/types';
import type { AppDb } from '@/db/types';
import { deletePhotoFiles } from '@/lib/photoFiles';

import { tellDrafts } from './draftEvents';
import { DraftKeeper } from './draftKeeper';
import { readPayload, writePayload, type DraftPayload } from './draftPayload';

export type DraftSlot = { id: string; kind: DraftKind; recipeId?: string };

/** What stands on the screen; null when nothing differs from what is saved. */
export type DraftWork = { title: string; payload: Omit<DraftPayload, 'files'> } | null;

type Mutate = ReturnType<typeof useDbMutation>;

/** One piece of unfinished work: written while the user works, until it is saved or dropped. */
class OpenDraft {
  private readonly keeper: DraftKeeper<DraftWork>;
  private stored: string | null;
  private readonly files: Set<string>;

  constructor(
    private readonly slot: DraftSlot,
    private readonly db: AppDb,
    private readonly mutate: Mutate,
    kept: { text: string; payload: DraftPayload } | null,
  ) {
    this.stored = kept?.text ?? null;
    this.files = new Set(kept?.payload.files);
    this.keeper = new DraftKeeper((work) => this.write(work));
  }

  readonly keep = (work: DraftWork) => this.keeper.keep(work);
  readonly flush = () => this.keeper.flush();

  /** Photo files stored on the way: they stay while the draft does. */
  readonly addFiles = (paths: readonly string[]) => {
    for (const path of paths) this.files.add(path);
  };

  /** Inside the transaction that saves the work, so there is never both or neither. */
  readonly removeIn = (tx: AppDb) => removeDraft(tx, this.slot.id);

  /** The work is saved or thrown away: no more writing, and no file is left behind. */
  readonly finish = () => {
    this.keeper.close();
    this.stored = null;
    this.freeFiles();
  };

  /** The screen closes. */
  readonly leave = () => {
    this.keeper.flush();
    if (this.stored !== null) tellDrafts({ type: 'kept', id: this.slot.id });
    else this.freeFiles();
  };

  private freeFiles() {
    if (this.files.size === 0) return;
    const free = freePhotoFiles(this.db, [...this.files]);
    if (free.length > 0) deletePhotoFiles(free);
    this.files.clear();
  }

  private write(work: DraftWork) {
    const { id, kind, recipeId = null } = this.slot;
    if (work === null) {
      if (this.stored !== null) this.mutate((db) => removeDraft(db, id));
      this.stored = null;
      return;
    }
    const text = writePayload({ ...work.payload, files: [...this.files] });
    if (text === this.stored) return;
    this.mutate((db) => keepDraft(db, { id, kind, recipeId, title: work.title, payload: text }));
    this.stored = text;
  }
}

function readable(db: AppDb, stored: string): DraftPayload {
  const { form, ...rest } = readPayload(stored);
  if (!form) return rest;
  const values = withoutGone(db, form.values);
  return { ...rest, form: { ...form, values, base: withoutGone(db, form.base) } };
}

/**
 * Keeps the work of a screen as a draft (docs/adr/0037). `start` is what an earlier visit left.
 * Everything returned stays the same object for as long as the screen is open.
 */
export function useDraft(slot: DraftSlot) {
  const db = useDb();
  const mutate = useDbMutation();
  const [{ draft, start }] = useState(() => {
    const row = getDraft(db, slot.id);
    const payload = row && readable(db, row.payload);
    const kept = row && payload ? { text: row.payload, payload } : null;
    return {
      draft: new OpenDraft(slot, db, mutate, kept),
      start: row && payload ? { payload, at: row.updatedAt } : null,
    };
  });

  const { id } = slot;
  useEffect(() => {
    tellDrafts({ type: 'opened', id });
    // The system may end the app at any time once it is out of sight.
    const listening = AppState.addEventListener('change', (state) => {
      if (state !== 'active') draft.flush();
    });
    return () => {
      listening.remove();
      draft.leave();
    };
  }, [draft, id]);

  return useMemo(() => {
    const discard = () =>
      tellDrafts({
        type: 'discard',
        id,
        onDone: () => {
          draft.finish();
          if (router.canGoBack()) router.back();
          else router.replace('/');
        },
      });
    const { keep, addFiles, removeIn, finish } = draft;
    return { start, keep, addFiles, removeIn, finish, discard };
  }, [draft, id, start]);
}
