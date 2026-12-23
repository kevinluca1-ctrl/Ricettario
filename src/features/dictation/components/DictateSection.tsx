import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiBlock } from '@/features/account/useAiAccess';
import type { AiError } from '@/features/import/ai/aiClient';
import { MAX_RECIPE_TRANSCRIPT } from '@/features/import/ai/dictateRecipe';
import { AiHint } from '@/features/import/components/AiHint';
import { DictationField } from '@/features/speech/DictationField';
import { spacing } from '@/theme';

/** Anything shorter is no recipe yet. */
const MIN_TEXT = 20;

type Props = {
  text: string;
  onTextChange: (text: string) => void;
  /** Why the AI is not open, or null. */
  blocked: AiBlock | null;
  busy: boolean;
  error: AiError | null;
  onRead: () => void;
  onCancel: () => void;
  onOpenSettings: () => void;
};

/** Tell the recipe, read what was understood, and let the AI put it in order. */
export function DictateSection({
  text,
  onTextChange,
  blocked,
  busy,
  error,
  onRead,
  onCancel,
  onOpenSettings,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [listening, setListening] = useState(false);
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <View style={styles.section}>
      <Text variant="bodySmall" style={muted}>
        {t('dictate.body')}
      </Text>
      <DictationField
        label={t('dictate.label')}
        value={text}
        onChange={onTextChange}
        maxLength={MAX_RECIPE_TRANSCRIPT}
        disabled={busy}
        onListening={setListening}
        testID="dictate-text"
      />
      {error ? (
        <HelperText type="error" testID="dictate-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {blocked !== null ? (
        <AiHint blocked={blocked} onOpenSettings={onOpenSettings} testID="dictate-sign-in" />
      ) : busy ? (
        <View style={styles.busy} testID="dictate-busy">
          <ActivityIndicator />
          <Text style={[styles.flex, muted]}>{t('dictate.busy')}</Text>
          <Button onPress={onCancel} testID="dictate-cancel">
            {t('form.cancel')}
          </Button>
        </View>
      ) : (
        <Button
          mode="contained"
          icon="creation-outline"
          disabled={listening || text.trim().length < MIN_TEXT}
          onPress={onRead}
          testID="dictate-read"
        >
          {t('dictate.read')}
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  flex: { flex: 1 },
});
