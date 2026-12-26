import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiError } from '@/features/import/ai/aiClient';
import { addedColors, radius, spacing } from '@/theme';

const LIST_COMMA = ', ';

/** What the green frames in the form mean, with the way back right after filling in. */
export function FilledInLegend({ onUndo }: { onUndo: (() => void) | null }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  return (
    <View style={styles.line} testID="suggestion-legend">
      <View style={[styles.sample, { borderColor: addedColors(theme).line }]} />
      <Text
        variant="bodySmall"
        style={[styles.text, { color: theme.colors.onSurfaceVariant }]}
        accessibilityLiveRegion="polite"
      >
        {t('suggestions.legend')}
      </Text>
      {onUndo ? (
        <Button compact icon="undo" onPress={onUndo} testID="suggestions-undo">
          {t('suggestions.undo')}
        </Button>
      ) : null}
    </View>
  );
}

type FillProps = {
  /** The one AI offer of the form; null hides it (nothing is missing, or no title yet). */
  fill: { missing: readonly string[]; writes: boolean; onPress: () => void } | null;
  busy: boolean;
  error: AiError | null;
  /** The AI answered but had nothing to add. */
  nothing: boolean;
};

/** Lets the AI fill what is still empty, and says how that went. */
export function FillWithAi({ fill, busy, error, nothing }: FillProps) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const quiet = { color: theme.colors.onSurfaceVariant };
  if (!fill && !busy && !error && !nothing) return null;
  return (
    <View style={styles.fill}>
      {busy ? (
        <View style={styles.line} testID="fill-asking">
          <ActivityIndicator />
          <Text variant="bodyMedium" style={styles.text}>
            {t('fillAi.asking')}
          </Text>
        </View>
      ) : null}
      {!busy && fill ? (
        <>
          <Button mode="outlined" icon="creation-outline" onPress={fill.onPress} testID="fill-gaps">
            {t('fillAi.button')}
          </Button>
          <Text variant="bodySmall" style={quiet}>
            {fill.writes
              ? t('fillAi.writes')
              : t('fillAi.details', { fields: fill.missing.join(LIST_COMMA) })}
          </Text>
        </>
      ) : null}
      {error ? (
        <HelperText type="error" testID="fill-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {nothing ? (
        <View style={styles.line} testID="fill-nothing">
          <Icon source="check" size={18} color={theme.colors.onSurfaceVariant} />
          <Text variant="bodySmall" style={[styles.text, quiet]}>
            {t('fillAi.nothing')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sample: { width: 22, height: 16, borderWidth: 2, borderRadius: radius.sm / 2 },
  text: { flex: 1 },
  fill: { gap: spacing.xs },
});
