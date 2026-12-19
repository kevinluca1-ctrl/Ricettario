import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { SuggestionSource } from '../merge';

const SUGGESTED_ICON = 'auto-fix';

/** Below this width (in dp) the note and the button stack, so the note keeps whole words. */
export const NARROW_BOX = 240;

type Props = {
  /** Set while the field holds an unconfirmed suggestion. */
  source: SuggestionSource | undefined;
  onKeep: () => void;
  testID?: string;
  children: ReactNode;
};

/** Tints a form field that holds a suggestion and says where it comes from. */
export function SuggestedField({ source, onKeep, testID, children }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [width, setWidth] = useState<number | null>(null);
  if (!source) return <>{children}</>;
  const narrow = width !== null && width < NARROW_BOX;
  return (
    <View
      style={[styles.box, { backgroundColor: theme.colors.secondaryContainer }]}
      testID={testID}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {children}
      <View
        style={[styles.row, narrow && styles.rowNarrow]}
        testID={testID ? `${testID}-note` : undefined}
      >
        <Icon source={SUGGESTED_ICON} size={16} color={theme.colors.onSecondaryContainer} />
        <Text
          variant="bodySmall"
          style={[styles.text, { color: theme.colors.onSecondaryContainer }]}
        >
          {t('suggestions.suggestedFrom', { source: t(`suggestions.source.${source}`) })}
        </Text>
        <Button
          compact
          mode="text"
          onPress={onKeep}
          style={narrow ? styles.keepNarrow : undefined}
          testID={testID ? `${testID}-keep` : undefined}
        >
          {t('suggestions.keep')}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, padding: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.xs },
  rowNarrow: { flexWrap: 'wrap' },
  keepNarrow: { marginLeft: 'auto' },
  text: { flex: 1, minWidth: 80 },
});
