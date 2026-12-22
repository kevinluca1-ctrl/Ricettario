import { StyleSheet, View } from 'react-native';
import { Button, Icon, IconButton, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { SheetAction } from './BottomSheet';
import type { Selection } from './useSelection';

type Props = {
  selection: Selection;
  actions: readonly SheetAction[];
  testID?: string;
};

/** What can be done with the selected things. Takes the place of the screen's own bottom button. */
export function SelectionBar({ selection, actions, testID = 'selection-bar' }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!selection.active) return null;
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.elevation.level2,
          borderTopColor: theme.colors.outlineVariant,
        },
      ]}
      testID={testID}
    >
      <View style={styles.head}>
        <IconButton
          icon="close"
          size={22}
          style={styles.close}
          onPress={selection.clear}
          accessibilityLabel={t('select.end')}
          testID="selection-end"
        />
        <Text variant="titleMedium" style={styles.count} accessibilityLiveRegion="polite">
          {t('select.count', { count: selection.ids.length })}
        </Text>
        {!selection.allSelected ? (
          <Button compact onPress={selection.selectAll} testID="selection-all">
            {t('select.all')}
          </Button>
        ) : null}
      </View>
      <View style={styles.actions}>
        {actions.map((action) => {
          const color = action.destructive ? theme.colors.error : theme.colors.onSurface;
          return (
            <TouchableRipple
              key={action.key}
              onPress={action.onPress}
              disabled={action.disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: action.disabled }}
              style={[styles.action, action.disabled && styles.disabled]}
              borderless
              testID={action.testID}
            >
              <View style={styles.actionBody}>
                <Icon source={action.icon} size={24} color={color} />
                <Text variant="labelMedium" style={[styles.label, { color }]} numberOfLines={2}>
                  {action.title}
                </Text>
              </View>
            </TouchableRipple>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.sm },
  close: { margin: 0, width: 48, height: 48 },
  count: { flex: 1 },
  actions: { flexDirection: 'row', paddingHorizontal: spacing.xs },
  action: { flex: 1, borderRadius: radius.md },
  actionBody: { alignItems: 'center', gap: 4, paddingVertical: spacing.sm, minHeight: 56 },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.4 },
});
