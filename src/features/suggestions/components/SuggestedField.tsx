import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { addedColors, radius } from '@/theme';

import type { SuggestionSource } from '../merge';

const FILLED_ICON = 'auto-fix';

type Props = {
  /** Set while the field holds what was filled in for the user, unchanged. */
  source: SuggestionSource | undefined;
  testID?: string;
  children: ReactNode;
};

/**
 * A green frame around a form field that was filled in for the user (docs/adr/0038). It counts
 * as part of the recipe; the frame goes with the first change. It lies over the field and takes
 * no room, so nothing jumps and an open keyboard stays open when it goes.
 */
export function SuggestedField({ source, testID, children }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { line, glow } = addedColors(theme);
  return (
    <View>
      {children}
      {source ? (
        <View
          pointerEvents="none"
          style={[styles.frame, { borderColor: line, boxShadow: `0px 0px 8px 1px ${glow}` }]}
          testID={testID}
        >
          <View
            style={[styles.badge, { backgroundColor: theme.colors.background }]}
            accessible
            accessibilityRole="image"
            accessibilityLabel={t(`suggestions.source.${source}`)}
          >
            <Icon source={FILLED_ICON} size={14} color={line} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    top: -3,
    right: -3,
    bottom: -3,
    left: -3,
    borderWidth: 2,
    borderRadius: radius.md,
  },
  badge: {
    position: 'absolute',
    top: -9,
    right: 12,
    paddingHorizontal: 3,
    borderRadius: radius.full,
  },
});
