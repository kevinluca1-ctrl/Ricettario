import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { BottomSheet, Chip, ListRow } from '@/ui';

export type FilterGroup = {
  key: string;
  label: string;
  /** `section`: the group of the library it belongs to, shown when all options are open. */
  options: readonly { value: string; label: string; section?: string }[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
};

/** A filter with its own dialog (origin, nutrition limits). */
export type FilterRow = {
  key: string;
  label: string;
  icon: string;
  value: string;
  onPress: () => void;
  testID: string;
};

type Props = {
  visible: boolean;
  groups: readonly FilterGroup[];
  rows: readonly FilterRow[];
  /** Recipes the current choice shows. */
  count: number;
  onClear?: () => void;
  onDismiss: () => void;
};

/** More options than this start folded; long lists (tags) would bury the other groups. */
const SHOWN_OPTIONS = 8;

/** All filters of the recipe list in one place; the list behind it follows at once. */
export function FilterSheet({ visible, groups, rows, count, onClear, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  return (
    <BottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title={t('list.filters.title')}
      testID="filter-sheet"
      footer={
        <View style={styles.footer}>
          {onClear ? (
            <Button onPress={onClear} testID="filters-clear">
              {t('list.filters.clear')}
            </Button>
          ) : null}
          <Button mode="contained" onPress={onDismiss} style={styles.show} testID="filters-show">
            {t('list.filters.show', { count })}
          </Button>
        </View>
      }
    >
      {rows.map((row, index) => (
        <ListRow
          key={row.key}
          title={row.label}
          icon={row.icon}
          value={row.value}
          divider={index > 0}
          onPress={row.onPress}
          testID={row.testID}
        />
      ))}
      {groups
        .filter((group) => group.options.length > 0)
        .map((group) => (
          <Group key={group.key} group={group} moreLabel={t('list.filters.more')} />
        ))}
    </BottomSheet>
  );
}

function Group({ group, moreLabel }: { group: FilterGroup; moreLabel: string }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const all = expanded || group.options.length <= SHOWN_OPTIONS + 1;
  const shown = all
    ? group.options
    : group.options.filter(
        (option, index) => index < SHOWN_OPTIONS || option.value === group.value,
      );
  const chip = (option: FilterGroup['options'][number]) => {
    const selected = option.value === group.value;
    return (
      <Chip
        key={option.value}
        selected={selected}
        onPress={() => group.onChange(selected ? undefined : option.value)}
        testID={`filter-${group.key}-${option.value}`}
      >
        {option.label}
      </Chip>
    );
  };
  const sections = expanded ? [...new Set(shown.map((option) => option.section ?? ''))] : [];
  if (sections.length > 1) {
    return (
      <View style={styles.group}>
        <Text variant="titleSmall">{group.label}</Text>
        {sections.map((section) => (
          <View key={section} style={styles.section}>
            <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {section}
            </Text>
            <View style={styles.chips}>
              {shown.filter((option) => (option.section ?? '') === section).map(chip)}
            </View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.group}>
      <Text variant="titleSmall">{group.label}</Text>
      <View style={styles.chips}>
        {shown.map(chip)}
        {all ? null : (
          <Chip opensMenu onPress={() => setExpanded(true)} testID={`filter-more-${group.key}`}>
            {moreLabel}
          </Chip>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: { gap: spacing.xs, paddingTop: spacing.xs },
  footer: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  show: { flex: 1 },
});
