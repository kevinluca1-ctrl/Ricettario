import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { FeedbackPreview } from '@/features/import/ai/feedback';
import { PAIRED_LABEL, spacing } from '@/theme';
import { BottomBar, Card, FormScroll, ListRow } from '@/ui';

type Props = {
  preview: FeedbackPreview;
  page: string | null;
  sending: boolean;
  /** With the number of the similar one it is added to, or null for one of its own. */
  onSend: (similar: number | null) => void;
  onChange: () => void;
};

/** Exactly what becomes public, before it does. */
export function CheckStep({ preview, page, sending, onSend, onChange }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [english, setEnglish] = useState(false);
  const [other, setOther] = useState(false);
  const { own, similar } = preview;
  const muted = { color: theme.colors.onSurfaceVariant };
  const shown = own ?? preview;
  return (
    <>
      <FormScroll contentContainerStyle={styles.content}>
        <Text variant="titleLarge">{t('feedback.check')}</Text>
        <Card>
          <View style={styles.text} testID="feedback-preview">
            <Text variant="titleMedium">{shown.title}</Text>
            <Text variant="bodyLarge">{shown.text}</Text>
            {page ? (
              <Text variant="bodyMedium" style={muted}>
                {t('feedback.page', { page })}
              </Text>
            ) : null}
          </View>
          {own ? (
            <ListRow
              divider
              icon="translate"
              title={t('feedback.english')}
              expanded={english}
              onPress={() => setEnglish(!english)}
              testID="feedback-english"
            />
          ) : null}
          {own && english ? (
            <View style={styles.text}>
              <Text variant="titleSmall">{preview.title}</Text>
              <Text variant="bodyMedium">{preview.text}</Text>
            </View>
          ) : null}
        </Card>
        {similar ? (
          <Card padded>
            <Text variant="titleSmall">{t('feedback.similar.title')}</Text>
            <Text variant="bodyMedium">
              {other
                ? t('feedback.similar.other')
                : t('feedback.similar.body', { title: similar.title })}
            </Text>
            {other ? null : (
              <Button style={styles.start} onPress={() => setOther(true)} testID="feedback-other">
                {t('feedback.similar.notMine')}
              </Button>
            )}
          </Card>
        ) : null}
        <Text variant="bodyMedium" style={muted}>
          {t('feedback.note')}
        </Text>
      </FormScroll>
      <BottomBar>
        <Button
          mode="outlined"
          disabled={sending}
          onPress={onChange}
          maxFontSizeMultiplier={PAIRED_LABEL}
          testID="feedback-change"
        >
          {t('feedback.change')}
        </Button>
        <Button
          mode="contained"
          icon="send"
          style={styles.grow}
          loading={sending}
          disabled={sending}
          maxFontSizeMultiplier={PAIRED_LABEL}
          onPress={() => onSend(similar && !other ? similar.number : null)}
          testID="feedback-send"
        >
          {t('feedback.send')}
        </Button>
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  text: { padding: spacing.md, gap: spacing.sm },
  start: { alignSelf: 'flex-start' },
  grow: { flex: 1 },
});
