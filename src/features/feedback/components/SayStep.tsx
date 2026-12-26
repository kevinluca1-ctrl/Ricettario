import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { FeedbackRow } from '@/db/repositories/feedback';
import type { AiError } from '@/features/import/ai/aiClient';
import { MAX_FEEDBACK_TEXT } from '@/features/import/ai/feedback';
import { DictationField } from '@/features/speech/DictationField';
import { spacing } from '@/theme';
import { BottomBar, CardGroup, FormScroll, ListRow } from '@/ui';

const MIN_TEXT = 5;
const ICONS: Record<FeedbackRow['status'], string> = {
  draft: 'pencil-outline',
  confirmed: 'clock-outline',
  sent: 'email-check-outline',
  done: 'check-circle-outline',
  declined: 'minus-circle-outline',
};
const OWN_WORDS = ['ai_offline', 'ai_not_known', 'ai_limit', 'ai_unavailable'] as const;

type Props = {
  said: string;
  onSaid: (text: string) => void;
  page: string | null;
  busy: boolean;
  error: AiError | null;
  onNext: () => void;
  /** Given earlier, with what became of it. */
  earlier: readonly FeedbackRow[];
};

export function SayStep({ said, onSaid, page, busy, error, onNext, earlier }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [listening, setListening] = useState(false);
  const muted = { color: theme.colors.onSurfaceVariant };
  const problem = OWN_WORDS.find((one) => one === error) ?? 'other';
  const status = ({ status: at, version }: FeedbackRow) =>
    at === 'done' && version
      ? t('feedback.status.doneIn', { version })
      : at === 'draft'
        ? undefined
        : t(`feedback.status.${at}`);
  return (
    <>
      <FormScroll contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text variant="titleLarge">{t('feedback.question')}</Text>
          <Text variant="bodyLarge" style={muted}>
            {t('feedback.hint')}
          </Text>
          {page ? (
            <Text variant="bodyMedium" style={muted}>
              {t('feedback.page', { page })}
            </Text>
          ) : null}
        </View>
        <DictationField
          label={t('feedback.label')}
          value={said}
          onChange={onSaid}
          maxLength={MAX_FEEDBACK_TEXT}
          disabled={busy}
          onListening={setListening}
          testID="feedback-said"
        />
        {error ? (
          <HelperText type="error" padding="none" testID="feedback-problem">
            {t(`feedback.problems.${problem}`)}
          </HelperText>
        ) : null}
        {earlier.length > 0 ? (
          <CardGroup title={t('feedback.earlier')}>
            {earlier.map((row, index) => (
              <ListRow
                key={row.id}
                divider={index > 0}
                icon={ICONS[row.status]}
                title={row.title}
                description={status(row)}
              />
            ))}
          </CardGroup>
        ) : null}
      </FormScroll>
      <BottomBar>
        {busy ? (
          <View style={styles.busy} testID="feedback-busy" accessibilityLiveRegion="polite">
            <ActivityIndicator />
            <Text style={styles.grow}>{t('feedback.busy')}</Text>
          </View>
        ) : (
          <Button
            mode="contained"
            style={styles.grow}
            disabled={listening || said.trim().length < MIN_TEXT}
            onPress={onNext}
            testID="feedback-next"
          >
            {t('feedback.next')}
          </Button>
        )}
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  head: { gap: spacing.xs },
  busy: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  grow: { flex: 1 },
});
