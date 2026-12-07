import { useEffect, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { addRecipePhotos } from '@/db/repositories/photos';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';

import type { CommonsPhoto } from './commons';
import {
  downloadCommonsPhoto,
  findCommonsPhoto,
  saveCommonsPhoto,
  savedCommonsPhoto,
} from './commonsClient';
import type { FetchJson } from './wikidataClient';

type Recipe = { id: string; wikidataId: string | null; hasPhotos: boolean };
type Options = { fetch?: FetchJson; download?: typeof downloadCommonsPhoto };

async function readDismissed(): Promise<string[]> {
  try {
    const parsed: unknown = JSON.parse(
      (await readSetting(SETTING_KEYS.dismissedPhotoSuggestions)) ?? '[]',
    );
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * A Commons photo offered as cover for a recipe picked from Wikidata that has no photo
 * yet (docs/PLAN.md 6.10, F54). Never added on its own: `accept` downloads and adds it,
 * `dismiss` hides it for this recipe for good. Follows the online suggestions switch;
 * offline or on errors nothing is offered.
 */
export function useCommonsSuggestion(recipe: Recipe, options: Options = {}) {
  const db = useDb();
  const mutate = useDbMutation();
  const { onlineSuggestions, onlineNoticeSeen } = usePreferences();
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  const [result, setResult] = useState<{ itemId: string; photo: CommonsPhoto | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { fetch, download = downloadCommonsPhoto } = options;

  useEffect(() => {
    let active = true;
    void readDismissed().then((ids) => {
      if (active) setDismissed(ids);
    });
    return () => {
      active = false;
    };
  }, []);

  const itemId = recipe.wikidataId;
  const active =
    onlineSuggestions &&
    onlineNoticeSeen &&
    itemId !== null &&
    !recipe.hasPhotos &&
    dismissed !== null &&
    !dismissed.includes(recipe.id);
  // A primary key read; no request when the answer is saved.
  const saved = active && itemId ? savedCommonsPhoto(db, itemId) : undefined;
  const hasSaved = saved !== undefined;

  useEffect(() => {
    if (!active || hasSaved || !itemId) return;
    const controller = new AbortController();
    findCommonsPhoto(itemId, { fetch, signal: controller.signal })
      .then((photo) => {
        if (controller.signal.aborted) return;
        saveCommonsPhoto(db, itemId, photo);
        setResult({ itemId, photo });
      })
      .catch(() => {
        // Offline, slow or refused: simply no suggestion.
      });
    return () => controller.abort();
  }, [active, hasSaved, itemId, db, fetch]);

  const photo = !active
    ? null
    : saved !== undefined
      ? saved
      : result?.itemId === itemId
        ? result.photo
        : null;

  const dismiss = () => {
    const next = [...(dismissed ?? []), recipe.id];
    setDismissed(next);
    void writeSetting(SETTING_KEYS.dismissedPhotoSuggestions, JSON.stringify(next));
  };

  /** Downloads and adds the photo; `onAdded` gets the new photo id, e.g. to crop it. */
  const accept = async (onAdded?: (photoId: string) => void) => {
    if (!photo || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const stored = await download(photo);
      const [id] = mutate((tx) => addRecipePhotos(tx, recipe.id, [stored]));
      if (id) onAdded?.(id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return { photo, accept, dismiss, busy, failed };
}
