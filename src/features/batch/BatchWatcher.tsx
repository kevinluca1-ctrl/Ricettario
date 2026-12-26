// Reads collected recipes wherever the user is in the app, and goes on after a restart
// (docs/adr/0041).
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { failReading, finishReading, listBatch, waitingRecipes } from '@/db/repositories/batch';
import type { DraftRow } from '@/db/repositories/drafts';
import type { AppDb } from '@/db/types';
import { NO_TITLE } from '@/features/dictation/recipePieces';
import { questionsToAsk } from '@/features/import/applyAnswers';
import type { DraftRecipe } from '@/features/import/draft';
import { loadCatalog } from '@/features/import/enrichCatalog';
import { mapDraft } from '@/features/import/mapDraft';
import { useLanguage } from '@/i18n/LanguageProvider';
import { Message } from '@/ui';

import { batchCounts, collectedPayload, workOf } from './batch';
import { readCollected } from './readCollected';
import { BatchReader, type ReaderState } from './reader';
import { onReadNow, setReaderState } from './status';

/** Where somebody sees by themselves that recipes are ready. */
const WATCHING = ['/recipe/batch', '/recipe/import'];

function asRead(db: AppDb, row: DraftRow, recipe: DraftRecipe) {
  const questions = questionsToAsk(mapDraft(recipe, loadCatalog(db)).questions).length;
  const { value } = recipe.title;
  return {
    title: value === NO_TITLE ? '' : value,
    payload: collectedPayload({ ...workOf(row.payload), recipe, questions }),
  };
}

export function BatchWatcher() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const pathname = usePathname();
  const waiting = useDbQuery(useCallback((base) => waitingRecipes(base).length, []));
  const [ready, setReady] = useState<number | null>(null);

  /** What the reader needs when a recipe has its turn, not when it was made. */
  const now = useRef({ language, t, pathname });
  useEffect(() => {
    now.current = { language, t, pathname };
  });

  const reader = useRef<BatchReader<DraftRow, DraftRecipe> | null>(null);
  useEffect(() => {
    let news = false;
    const made = new BatchReader<DraftRow, DraftRecipe>({
      waiting: () => waitingRecipes(db),
      read: (row) =>
        readCollected(workOf(row.payload), {
          language: now.current.language,
          questions: { quantityRange: (line) => now.current.t('import.questions.range', { line }) },
        }),
      onRead: (row, recipe) => {
        news = true;
        mutate((base) => finishReading(base, row.id, asRead(base, row, recipe)));
      },
      onFailed: (row, problem) => {
        news = true;
        mutate((base) => failReading(base, row.id, problem));
      },
      onState: (state: ReaderState) => {
        setReaderState(state);
        if (state.reading || state.paused || !news) return;
        news = false;
        const { toCheck } = batchCounts(listBatch(db), null);
        if (toCheck > 0 && !WATCHING.includes(now.current.pathname)) setReady(toCheck);
      },
    });
    reader.current = made;
    const start = () => {
      if (waitingRecipes(db).length > 0) made.start();
    };
    const forget = onReadNow(start);
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
    });
    return () => {
      forget();
      listening.remove();
      made.stop();
      setReaderState();
    };
  }, [db, mutate]);

  const before = useRef(0);
  useEffect(() => {
    // Fewer means that it is at work already.
    if (waiting > before.current) reader.current?.start();
    before.current = waiting;
  }, [waiting]);

  return (
    <Portal>
      <Message
        text={ready === null ? null : t('batch.ready', { count: ready })}
        onDismiss={() => setReady(null)}
        action={{
          label: t('batch.readyOpen'),
          onPress: () => router.push('/recipe/batch'),
          testID: 'batch-ready-open',
        }}
        testID="batch-ready"
      />
    </Portal>
  );
}
