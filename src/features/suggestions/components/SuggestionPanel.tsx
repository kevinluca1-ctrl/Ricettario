import { StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  Icon,
  IconButton,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiError } from '@/features/import/ai/aiClient';
import { radius, spacing } from '@/theme';

import type { SuggestionArea } from '../candidates';

export type SuggestedArea = {
  area: SuggestionArea;
  /** What is in it, e.g. "12 ingredients in 3 groups". */
  summary: string;
};

const LIST_COMMA = ', ';

type Props = {
  areas: readonly SuggestedArea[];
  onKeep: (area: SuggestionArea) => void;
  onRemove: (area: SuggestionArea) => void;
  onKeepAll: () => void;
  onRemoveAll: () => void;
  /** The one AI offer of the form; null hides it (nothing is missing, or no title yet). */
  fill: { missing: readonly string[]; writes: boolean; onPress: () => void } | null;
  busy: boolean;
  error: AiError | null;
  /** The AI answered but had nothing to add. */
  nothing: boolean;
};

/**
 * Everything suggested in the form, in one place (ADR-0015): one line per area to keep or
 * remove, and one button that lets the AI fill what is still empty.
 */
export function SuggestionPanel({
  areas,
  onKeep,
  onRemove,
  onKeepAll,
  onRemoveAll,
  fill,
  busy,
  error,
  nothing,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (areas.length === 0 && !fill && !busy && !error && !nothing) return null;
  const color = theme.colors.onSecondaryContainer;
  return (
    <View
      style={[styles.panel, { backgroundColor: theme.colors.secondaryContainer }]}
      testID="suggestion-panel"
    >
      {areas.length > 0 ? (
        <View testID="suggestion-bar">
          <Text variant="titleSmall" style={{ color }}>
            {t('suggestions.panel.title')}
          </Text>
          <Text variant="bodySmall" style={{ color }}>
            {t('suggestions.panel.body')}
          </Text>
          {areas.map(({ area, summary }) => {
            const name = t(`suggestions.areas.${area}`);
            return (
              <View key={area} style={styles.area} testID={`suggested-area-${area}`}>
                <View style={styles.text}>
                  <Text variant="bodyLarge" style={{ color }}>
                    {name}
                  </Text>
                  <Text variant="bodySmall" style={{ color }}>
                    {summary}
                  </Text>
                </View>
                <IconButton
                  icon="close"
                  iconColor={color}
                  accessibilityLabel={t('suggestions.panel.remove', { area: name })}
                  onPress={() => onRemove(area)}
                  style={styles.icon}
                  testID={`suggested-area-${area}-remove`}
                />
                <IconButton
                  icon="check"
                  iconColor={color}
                  accessibilityLabel={t('suggestions.panel.keep', { area: name })}
                  onPress={() => onKeep(area)}
                  style={styles.icon}
                  testID={`suggested-area-${area}-keep`}
                />
              </View>
            );
          })}
          <View style={styles.actions}>
            <Button compact onPress={onRemoveAll} testID="suggestions-remove">
              {t('suggestions.removeAll')}
            </Button>
            <Button compact mode="contained" onPress={onKeepAll} testID="suggestions-keep-all">
              {t('suggestions.acceptAll')}
            </Button>
          </View>
        </View>
      ) : null}
      {busy ? (
        <View style={styles.line} testID="fill-asking">
          <ActivityIndicator color={color} />
          <Text variant="bodyMedium" style={[styles.text, { color }]}>
            {t('fillAi.asking')}
          </Text>
        </View>
      ) : null}
      {!busy && fill ? (
        <View style={styles.fill}>
          <Button
            mode={areas.length > 0 ? 'outlined' : 'contained'}
            icon="creation-outline"
            onPress={fill.onPress}
            testID="fill-gaps"
          >
            {t('fillAi.button')}
          </Button>
          <Text variant="bodySmall" style={{ color }}>
            {fill.writes
              ? t('fillAi.writes')
              : t('fillAi.details', { fields: fill.missing.join(LIST_COMMA) })}
          </Text>
        </View>
      ) : null}
      {error ? (
        <HelperText type="error" testID="fill-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {nothing ? (
        <View style={styles.line} testID="fill-nothing">
          <Icon source="check" size={18} color={color} />
          <Text variant="bodySmall" style={[styles.text, { color }]}>
            {t('fillAi.nothing')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  area: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  text: { flex: 1 },
  icon: { margin: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  fill: { gap: spacing.xs },
});
