import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import {
  confirmFeedback,
  feedbackDraft,
  keepSaid,
  listFeedback,
  waitingFeedback,
} from '@/db/repositories/feedback';
import { useAiAccess } from '@/features/account/useAiAccess';
import { CheckStep } from '@/features/feedback/components/CheckStep';
import { SayStep } from '@/features/feedback/components/SayStep';
import { deliverFeedback } from '@/features/feedback/deliver';
import { HELP_TOPICS, type HelpTopic } from '@/features/help/topics';
import { previewFeedbackWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { FeedbackPreview } from '@/features/import/ai/feedback';
import { installedVersion } from '@/features/updates/updates';
import { useLanguage } from '@/i18n/LanguageProvider';
import { newId } from '@/lib/id';
import { EmptyState } from '@/ui';

const isTopic = (page: string | null | undefined): page is HelpTopic =>
  typeof page === 'string' && Object.hasOwn(HELP_TOPICS, page);

/** Feedback of family and friends (docs/adr/0042): say it, read it once, send it. */
export default function FeedbackScreen() {
  const { t, i18n } = useTranslation();
  const { t: tHelp } = useTranslation('help');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const { ready, unlimited } = useAiAccess();
  const params = useLocalSearchParams<{ page?: string }>();
  const earlier = useDbQuery(listFeedback);

  const [{ id, page }, setOne] = useState(() => {
    const kept = feedbackDraft(db);
    return kept
      ? { id: kept.id, page: kept.page }
      : { id: newId(), page: isTopic(params.page) ? params.page : null };
  });
  const [said, setSaid] = useState(() => feedbackDraft(db)?.said ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [preview, setPreview] = useState<FeedbackPreview | null>(null);
  const [thanks, setThanks] = useState<'sent' | 'waiting' | null>(null);

  const topic = isTopic(page) ? page : null;
  // The project page is in English.
  const pageInEnglish = topic ? i18n.getFixedT('en', 'help')(`topics.${topic}.title`) : null;

  const next = async () => {
    setBusy(true);
    setError(null);
    const result = await previewFeedbackWithAi({
      said: said.trim(),
      page: pageInEnglish,
      uiLanguage: language,
    });
    setBusy(false);
    if (result.ok) setPreview(result.preview);
    else setError(result.error);
  };

  const send = async (similar: number | null) => {
    if (!preview) return;
    const { kind, title, text, own } = preview;
    const payload = JSON.stringify({
      kind,
      title,
      text,
      own,
      language,
      page: pageInEnglish,
      version: installedVersion(),
      similar,
    });
    setBusy(true);
    mutate((base) => confirmFeedback(base, id, { title: (own ?? preview).title, payload }));
    await deliverFeedback(db, mutate);
    setBusy(false);
    setPreview(null);
    setThanks(waitingFeedback(db).some((row) => row.id === id) ? 'waiting' : 'sent');
  };

  if (ready && !unlimited) {
    return (
      <EmptyState
        icon="account-heart-outline"
        title={t('feedback.closed.title')}
        body={t('feedback.closed.body')}
      />
    );
  }
  if (thanks) {
    return (
      <EmptyState
        icon={thanks === 'sent' ? 'heart-outline' : 'clock-outline'}
        title={t('feedback.thanks.title')}
        body={t(`feedback.thanks.${thanks}`)}
        testID="feedback-thanks"
      >
        <Button
          mode="contained"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          testID="feedback-close"
        >
          {t('feedback.thanks.close')}
        </Button>
        <Button
          onPress={() => {
            setOne({ id: newId(), page: null });
            setSaid('');
            setThanks(null);
          }}
          testID="feedback-more"
        >
          {t('feedback.thanks.more')}
        </Button>
      </EmptyState>
    );
  }
  const pageName = topic ? tHelp(`topics.${topic}.title`) : null;
  if (preview) {
    return (
      <CheckStep
        preview={preview}
        page={pageName}
        sending={busy}
        onSend={(similar) => void send(similar)}
        onChange={() => setPreview(null)}
      />
    );
  }
  return (
    <SayStep
      said={said}
      onSaid={(text) => {
        setSaid(text);
        setError(null);
        mutate((base) => keepSaid(base, { id, said: text, page }));
      }}
      page={pageName}
      busy={busy}
      error={error}
      onNext={() => void next()}
      earlier={earlier}
    />
  );
}
