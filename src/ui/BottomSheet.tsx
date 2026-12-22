import { Fragment, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal, Portal, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/theme';

import { ListRow } from './ListRow';
import { RevealScroll } from './RevealScroll';

type SheetProps = {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  children: ReactNode;
  /** Stays above while the content scrolls (a preview); scrolls along on a very low screen. */
  top?: ReactNode;
  /** Stays at the bottom while the content scrolls (buttons). */
  footer?: ReactNode;
  testID?: string;
};

/** Below this height a fixed upper part would leave no room for the rest. */
const LOW_SCREEN = 560;

/**
 * Choices and actions come from the bottom, where the thumb is. The back button and a tap
 * outside close it. Like every Paper portal, the content cannot use database hooks itself.
 */
export function BottomSheet({
  visible,
  onDismiss,
  title,
  children,
  top,
  footer,
  testID,
}: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  if (!visible) return null;
  return (
    <Portal>
      <Modal visible onDismiss={onDismiss} style={styles.modal}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.elevation.level2,
              maxHeight: height * 0.85,
              paddingBottom: insets.bottom + spacing.md,
            },
          ]}
          testID={testID}
        >
          <View style={[styles.handle, { backgroundColor: theme.colors.outlineVariant }]} />
          {title ? (
            <Text variant="titleLarge" style={styles.title}>
              {title}
            </Text>
          ) : null}
          {height >= LOW_SCREEN ? top : null}
          <RevealScroll style={styles.scroll}>
            {height < LOW_SCREEN ? top : null}
            {children}
          </RevealScroll>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </Modal>
    </Portal>
  );
}

export type SheetAction = {
  key: string;
  title: string;
  description?: string;
  icon: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  testID?: string;
  /** Puts something around the row, for example the frame of the guide. */
  wrap?: (row: ReactElement) => ReactElement;
};

type ActionProps = {
  visible: boolean;
  onDismiss: () => void;
  title?: string;
  /** Stands above the rows. */
  hint?: ReactNode;
  /** Groups are separated by a line. */
  groups: readonly (readonly SheetAction[])[];
  testID?: string;
};

/** A menu as a sheet: large rows with an icon and, where needed, a short explanation. */
export function ActionSheet({ visible, onDismiss, title, hint, groups, testID }: ActionProps) {
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={title} testID={testID}>
      {hint}
      {groups
        .filter((group) => group.length > 0)
        .map((group, index) =>
          group.map((action, position) => {
            const row = (
              <ListRow
                title={action.title}
                description={action.description}
                icon={action.icon}
                destructive={action.destructive}
                disabled={action.disabled}
                divider={index > 0 && position === 0}
                plain
                onPress={() => {
                  onDismiss();
                  action.onPress();
                }}
                testID={action.testID}
              />
            );
            return <Fragment key={action.key}>{action.wrap ? action.wrap(row) : row}</Fragment>;
          }),
        )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  modal: { justifyContent: 'flex-end', marginTop: 0, marginBottom: 0 },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.sm },
  title: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  scroll: { flexGrow: 0 },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});
