import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  measure,
  scrollTo,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Appbar, Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';
import { edgeScrollSpeed, moveItem, shiftFor, targetIndex } from '../reorder';

type Props<T> = {
  title: string;
  items: T[];
  keyOf: (item: T) => string;
  renderLabel: (item: T, index: number) => ReactNode;
  onDone: (items: T[]) => void;
  onCancel: () => void;
};

const GAP = spacing.xs;
/** Height of the band at the top and bottom of the list that scrolls while dragging. */
const EDGE = 72;
/** Points per frame at the very edge. */
const MAX_SCROLL_SPEED = 14;
const DRAG_ICON = 'drag';
const MOVE_UP = 'moveUp';
const MOVE_DOWN = 'moveDown';

/** Drag state shared between the rows and the list, read on the UI thread. */
type DragState = {
  /** Index of the dragged row, -1 when nothing is dragged. */
  active: SharedValue<number>;
  /** Index the dragged row would land on now. */
  hovered: SharedValue<number>;
  /** Finger movement since the drag began. */
  dy: SharedValue<number>;
  /** List scroll offset now and when the drag began. */
  scrollY: SharedValue<number>;
  startScroll: SharedValue<number>;
  /** Finger position inside the visible list, for scrolling at the edges. */
  fingerY: SharedValue<number>;
  viewport: SharedValue<{ top: number; height: number }>;
  heights: SharedValue<number[]>;
};

/**
 * Full-screen list for reordering by drag. Kept out of the scrolling form on
 * purpose: drag lists nested in a scroll view swallowed scroll gestures.
 * Screen readers get "move up" and "move down" actions on each row instead.
 */
export function ReorderSheet<T>({ title, items, keyOf, renderLabel, onDone, onCancel }: Props<T>) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [order, setOrder] = useState(items);
  const [lifted, setLifted] = useState(-1);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const contentHeight = useSharedValue(0);
  const active = useSharedValue(-1);
  const dy = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const viewport = useSharedValue({ top: 0, height: 0 });
  const heights = useSharedValue<number[]>(items.map(() => 0));
  const hovered = useDerivedValue(() => {
    const from = active.get();
    if (from < 0) return -1;
    return targetIndex(heights.get(), from, dy.get() + scrollY.get() - startScroll.get(), GAP);
  });
  const drag: DragState = {
    active,
    hovered,
    dy,
    scrollY,
    startScroll,
    fingerY,
    viewport,
    heights,
  };

  // Scroll while the finger rests near the top or bottom edge.
  useFrameCallback(() => {
    if (active.get() < 0) return;
    const { height } = viewport.get();
    const speed = edgeScrollSpeed(fingerY.get(), height, EDGE, MAX_SCROLL_SPEED);
    if (speed === 0) return;
    const max = Math.max(0, contentHeight.get() - height);
    const next = Math.min(max, Math.max(0, scrollY.get() + speed));
    if (next !== scrollY.get()) scrollTo(scrollRef, 0, next, false);
  });

  // Drop the drag offsets only once the rows are laid out in their new order,
  // so the dropped row does not jump back for a frame.
  useLayoutEffect(() => {
    active.set(-1);
    dy.set(0);
  }, [order, active, dy]);

  // Reads the latest order through the updater: gesture callbacks may hold an older closure.
  const move = (from: number, to: number) => {
    setLifted(-1);
    const target = Math.max(0, Math.min(items.length - 1, to));
    if (target === from) {
      active.set(-1);
      dy.set(0);
      return;
    }
    heights.set(moveItem(heights.get(), from, target));
    setOrder((current) => moveItem(current, from, target));
  };

  const setHeight = (index: number, height: number) => {
    const next = heights.get().slice();
    next[index] = height;
    heights.set(next);
  };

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
        <Animated.ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.list}
          onContentSizeChange={(_width, height) => contentHeight.set(height)}
        >
          {order.map((item, index) => (
            <ReorderRow
              key={keyOf(item)}
              index={index}
              count={order.length}
              drag={drag}
              lifted={lifted === index}
              scrollRef={scrollRef}
              onLift={setLifted}
              onMove={move}
              onHeight={setHeight}
            >
              {renderLabel(item, index)}
            </ReorderRow>
          ))}
        </Animated.ScrollView>
      </GestureHandlerRootView>
    </Modal>
  );
}

type RowProps = {
  index: number;
  count: number;
  drag: DragState;
  lifted: boolean;
  scrollRef: ReturnType<typeof useAnimatedRef<Animated.ScrollView>>;
  onLift: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onHeight: (index: number, height: number) => void;
  children: ReactNode;
};

function ReorderRow({
  index,
  count,
  drag,
  lifted,
  scrollRef,
  onLift,
  onMove,
  onHeight,
  children,
}: RowProps) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { active, hovered, dy, scrollY, startScroll, fingerY, viewport, heights } = drag;

  // Starts on touch, so the list does not take the gesture as a scroll.
  const pan = usePanGesture({
    minDistance: 0,
    onActivate: (event) => {
      'worklet';
      const frame = measure(scrollRef);
      if (frame) viewport.set({ top: frame.pageY, height: frame.height });
      startScroll.set(scrollY.get());
      dy.set(0);
      fingerY.set(event.absoluteY - viewport.get().top);
      active.set(index);
      scheduleOnRN(onLift, index);
    },
    onUpdate: (event) => {
      'worklet';
      dy.set(event.translationY);
      fingerY.set(event.absoluteY - viewport.get().top);
    },
    onFinalize: () => {
      'worklet';
      if (active.get() !== index) return;
      scheduleOnRN(onMove, index, hovered.get());
    },
  });

  const animatedStyle = useAnimatedStyle(() => {
    const from = active.get();
    if (from === index) {
      return {
        zIndex: 1,
        transform: [{ translateY: dy.get() + scrollY.get() - startScroll.get() }, { scale: 1.02 }],
      };
    }
    if (from < 0) return { zIndex: 0, transform: [{ translateY: 0 }, { scale: 1 }] };
    const room = (heights.get()[from] ?? 0) + GAP;
    return {
      zIndex: 0,
      transform: [
        { translateY: withTiming(shiftFor(index, from, hovered.get(), room), { duration: 150 }) },
        { scale: 1 },
      ],
    };
  });

  const actions = [
    ...(index > 0 ? [{ name: MOVE_UP, label: t('form.moveUp') }] : []),
    ...(index < count - 1 ? [{ name: MOVE_DOWN, label: t('form.moveDown') }] : []),
  ];
  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === MOVE_UP) onMove(index, index - 1);
    if (event.nativeEvent.actionName === MOVE_DOWN) onMove(index, index + 1);
  };

  return (
    <Animated.View
      style={animatedStyle}
      onLayout={(event) => onHeight(index, event.nativeEvent.layout.height)}
      accessible
      accessibilityActions={actions}
      onAccessibilityAction={onAction}
      testID={`reorder-row-${index}`}
    >
      <Surface
        elevation={lifted ? 3 : 0}
        style={[styles.row, { backgroundColor: theme.colors.surface }]}
      >
        <GestureDetector gesture={pan}>
          <View
            style={styles.handle}
            accessibilityLabel={t('form.dragHandle')}
            testID={`reorder-handle-${index}`}
          >
            <Icon source={DRAG_ICON} size={24} color={theme.colors.onSurfaceVariant} />
          </View>
        </GestureDetector>
        <View style={styles.label}>{children}</View>
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hint: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  list: { padding: spacing.md, gap: GAP },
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
