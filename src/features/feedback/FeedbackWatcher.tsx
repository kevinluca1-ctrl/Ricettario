import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { finishedNews, markTold, openFeedback, setProgress } from '@/db/repositories/feedback';
import type { FeedbackRow } from '@/db/repositories/feedback';
import { useAiAccess } from '@/features/account/useAiAccess';
import { isCheckDue, isNewer } from '@/features/updates/release';
import { installedVersion } from '@/features/updates/updates';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';
import { Message } from '@/ui';

import { deliverFeedback } from './deliver';
import { lookUpProgress } from './progress';

/**
 * Sends feedback that waits for a connection, asks once a day what became of the rest, and says
 * so when something is done in the version that runs here. Only for accounts that can give any.
 */
export function FeedbackWatcher() {
  const { t } = useTranslation();
  const db = useDb();
  const mutate = useDbMutation();
  const { unlimited } = useAiAccess();
  const [news, setNews] = useState<FeedbackRow | null>(null);

  useEffect(() => {
    if (!unlimited) return;
    let mounted = true;
    const look = async () => {
      await deliverFeedback(db, mutate);
      const open = openFeedback(db);
      const asked = Number((await readSetting(SETTING_KEYS.feedbackAskedAt)) ?? 0);
      if (open.length > 0 && isCheckDue(asked, Date.now())) {
        const found = await lookUpProgress(open.flatMap(({ issue }) => issue ?? []));
        void writeSetting(SETTING_KEYS.feedbackAskedAt, String(Date.now()));
        mutate((base) => {
          for (const { id, issue } of open) {
            const progress = issue === null ? undefined : found.get(issue);
            if (progress) setProgress(base, id, progress);
          }
        });
      }
      // Done in a version that is not installed yet is said after the update.
      const done = finishedNews(db).find(
        ({ version }) => version !== null && !isNewer(version, installedVersion()),
      );
      if (!done || !mounted) return;
      mutate((base) => markTold(base, done.id));
      setNews(done);
    };
    // Without a connection it is asked the next time.
    const start = () => void look().catch(() => undefined);
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [db, mutate, unlimited]);

  return (
    <Portal>
      <Message
        text={news && t('feedback.news', { version: news.version, title: news.title })}
        onDismiss={() => setNews(null)}
        action={{ label: t('feedback.look'), onPress: () => router.push('/feedback') }}
        testID="feedback-news"
      />
    </Portal>
  );
}
