import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import DraggableFlatList, { ScaleDecorator } from 'react-native-draggable-flatlist';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Appbar, Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

type Props<T> = {
  title: string;
  items: T[];
  keyOf: (item: T) => string;
  renderLabel: (item: T, index: number) => ReactNode;
  onDone: (items: T[]) => void;
  onCancel: () => void;
};

/**
 * Full-screen list for reordering by drag. Kept out of the scrolling form on
 * purpose: drag lists nested in a scroll view swallowed scroll gestures.
 */
export function ReorderSheet<T>({ title, items, keyOf, renderLabel, onDone, onCancel }: Props<T>) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [order, setOrder] = useState(items);

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header elevated>
          <Appbar.Action icon="close" onPress={onCancel} accessibilityLabel={t('form.cancel')} />
          <Appbar.Content title={title} />
          <Appbar.Action
            icon="check"
            onPress={() => onDone(order)}
            accessibilityLabel={t('form.ok')}
            testID="reorder-done"
          />
        </Appbar.Header>
        <Text variant="bodySmall" style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>
          {t('form.dragHint')}
        </Text>
        <DraggableFlatList
          data={order}
          keyExtractor={keyOf}
          onDragEnd={({ data }) => setOrder(data)}
          contentContainerStyle={styles.list}
          renderItem={({ item, drag, isActive, getIndex }) => (
            <ScaleDecorator>
              <Surface
                elevation={isActive ? 3 : 0}
                style={[styles.row, { backgroundColor: theme.colors.surface }]}
              >
                <Pressable
                  onPressIn={drag}
                  hitSlop={8}
                  style={styles.handle}
                  accessibilityLabel={t('form.dragHandle')}
                >
                  <Icon source="drag" size={24} color={theme.colors.onSurfaceVariant} />
                </Pressable>
                <View style={styles.label}>{renderLabel(item, getIndex() ?? 0)}</View>
              </Surface>
            </ScaleDecorator>
          )}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hint: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  list: { padding: spacing.md, gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    paddingRight: spacing.sm,
    minHeight: 52,
  },
  handle: { padding: spacing.md },
  label: { flex: 1, paddingVertical: spacing.sm },
});
