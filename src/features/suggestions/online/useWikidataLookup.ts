import { useEffect, useState } from 'react';

import { useDb } from '@/db/DatabaseProvider';
import { useLanguage } from '@/i18n/LanguageProvider';

import { normalizeName } from '../match';
import type { WikidataDish } from './wikidata';
import {
  lookupKey,
  savedWikidata,
  saveWikidata,
  searchWikidata,
  type FetchJson,
} from './wikidataClient';

/** Wait this long after the last key press before going online. */
export const TYPING_PAUSE_MS = 700;
const MIN_LETTERS = 3;

type Options = { delayMs?: number; fetch?: FetchJson };

/**
 * Wikidata dishes for the typed title, or none. Only runs while `enabled` and for
 * three letters or more; uses the saved answer when there is one. Network errors and
 * time-outs give no suggestions and are not saved, so a later try can still succeed.
 */
export function useWikidataLookup(
  title: string,
  enabled: boolean,
  options: Options = {},
): WikidataDish[] {
  const db = useDb();
  const { language } = useLanguage();
  const [result, setResult] = useState<{ key: string; dishes: WikidataDish[] } | null>(null);
  const { delayMs = TYPING_PAUSE_MS, fetch } = options;

  const name = title.trim();
  const key = lookupKey(name, language);
  const active = enabled && normalizeName(name).length >= MIN_LETTERS;

  useEffect(() => {
    if (!active) return;
    const saved = savedWikidata(db, name, language);
    if (saved) {
      setResult({ key, dishes: saved });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchWikidata(name, language, { fetch, signal: controller.signal })
        .then((dishes) => {
          if (controller.signal.aborted) return;
          saveWikidata(db, name, language, dishes);
          setResult({ key, dishes });
        })
        .catch(() => {
          // Offline, slow or refused: the archive and the dictionary still work.
        });
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, db, name, language, key, delayMs, fetch]);

  return active && result?.key === key ? result.dishes : [];
}
