import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { ProfileCheck } from '@/features/diets/profileConflicts';
import { spacing } from '@/theme';
import { Card, ConfirmDialog } from '@/ui';

import type { CoreTemperatureWarning } from '../composed';

type Props = {
  /** What our own ingredient data says about the draft and the diet profile. */
  profile: ProfileCheck;
  temperatures: readonly CoreTemperatureWarning[];
  /** Back to the wishes; the draft is dropped. */
  onRewrite: () => void;
};

/** Above the review of a recipe the AI wrote: what it is, and what our own checks found. */
export function AiDraftPanel({ profile, temperatures, onRewrite }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  const warnings = [
    ...(profile.conflicts.length > 0
      ? [t('import.ai.conflicts', { list: profile.conflicts.join(', ') })]
      : []),
    ...temperatures.map((warning) => t('import.ai.temperature', warning)),
  ];
  return (
    <Card padded testID="ai-draft">
      <Text variant="titleSmall">{t('import.ai.title')}</Text>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('import.ai.body')}
      </Text>
      {warnings.map((warning) => (
        <View key={warning} style={styles.warning} testID="ai-draft-warning">
          <Icon source="alert-outline" size={20} color={theme.colors.error} />
          <Text variant="bodyMedium" style={[styles.text, { color: theme.colors.error }]}>
            {warning}
          </Text>
        </View>
      ))}
      {profile.unchecked.length > 0 ? (
        <Text variant="bodySmall" testID="ai-draft-unchecked">
          {t('import.ai.unchecked', { list: profile.unchecked.join(', ') })}
        </Text>
      ) : null}
      <Button
        icon="refresh"
        style={styles.start}
        onPress={() => setAsking(true)}
        testID="ai-draft-rewrite"
      >
        {t('import.ai.rewrite')}
      </Button>
      <ConfirmDialog
        visible={asking}
        title={t('import.ai.rewriteTitle')}
        body={t('import.ai.rewriteBody')}
        cancelLabel={t('form.keepEditing')}
        confirmLabel={t('import.ai.rewrite')}
        onCancel={() => setAsking(false)}
        onConfirm={onRewrite}
        confirmTestID="ai-draft-rewrite-confirm"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  warning: { flexDirection: 'row', gap: spacing.sm },
  text: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
