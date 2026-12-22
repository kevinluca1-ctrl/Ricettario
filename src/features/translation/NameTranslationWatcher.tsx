// New ingredients, tags and recipe titles get their names in the other languages by themselves (ADR-0016):
// signed in, the AI translates them as soon as they appear; without an account the app offers to
// type them. Every name can be corrected under "Own ingredients".
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Portal, Snackbar } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { listUnnamed, listUntitled, saveAiNames } from '@/db/repositories/ownFoods';
import { useAccount } from '@/features/account/useAccount';
import { translateWithAi } from '@/features/import/ai/aiClient';

import { useLanguage } from '@/i18n/LanguageProvider';

import { nameBatches } from './nameBatches';

/** Several new names (a whole recipe) go in one request. */
const COLLECT_MS = 2500;

export function NameTranslationWatcher({ delay = COLLECT_MS }: { delay?: number }) {
  const { t } = useTranslation('pantry');
  const { email, ready } = useAccount();
  const mutate = useDbMutation();
  const { language } = useLanguage();
  const names = useDbQuery(listUnnamed);
  const titles = useDbQuery(useCallback((db) => listUntitled(db, language), [language]));
  const pending = useMemo(() => [...names, ...titles], [names, titles]);
  const signedIn = email !== null;
  /** Not asked again before the app comes back: a failure must not turn into a loop. */
  const tried = useRef(new Set<string>());
  const running = useRef(false);
  const [round, setRound] = useState(0);
  const [offered, setOffered] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      tried.current.clear();
      setRound((now) => now + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const timer = setTimeout(() => {
      if (running.current) return;
      const batches = nameBatches(pending, tried.current);
      if (batches.length === 0) return;
      running.current = true;
      void (async () => {
        for (const { to, items } of batches) {
          for (const item of items) tried.current.add(`${item.kind}:${item.id}:${to}`);
          const result = await translateWithAi({ texts: items.map((item) => item.source), to });
          // Offline, busy or used up: the next start of the app tries again.
          if (!result.ok) break;
          mutate((db) =>
            saveAiNames(
              db,
              to,
              items.map((item, index) => ({ ...item, name: result.texts[index] ?? '' })),
            ),
          );
        }
        running.current = false;
        // Names that arrived meanwhile.
        setRound((now) => now + 1);
      })();
    }, delay);
    return () => clearTimeout(timer);
  }, [pending, signedIn, round, delay, mutate]);

  const foods = pending.filter((item) => item.kind === 'ingredient');
  const fresh = ready && !signedIn && foods.some((item) => !offered.has(item.id));
  const dismiss = () => setOffered(new Set(foods.map((item) => item.id)));

  return (
    <Portal>
      <Snackbar
        visible={fresh}
        onDismiss={dismiss}
        duration={8000}
        action={{ label: t('foods.translateNow'), onPress: () => router.push('/pantry/foods') }}
        testID="names-offer"
      >
        {t('foods.unnamed', { count: foods.length })}
      </Snackbar>
    </Portal>
  );
}
