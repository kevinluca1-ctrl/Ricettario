import { useContext, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { radius } from '@/theme';
import { RevealContext } from '@/ui';

import type { StepId } from './chapters';
import { useCurrentStep } from './store';

/** Space between the control and its frame, and how thick the frame is. */
const GAP = 3;
const LINE = 3;
const OUTSIDE = GAP + LINE;

/**
 * The form of what is framed. The corners of the frame run parallel to it: round the outside
 * with the space added, inside a card with the space taken off.
 */
const SHAPES = {
  /** Buttons, one-line fields, chips, switches. */
  pill: { inset: -OUTSIDE, borderRadius: radius.full },
  /** The big plus. */
  fab: { inset: -OUTSIDE, borderRadius: radius.md + OUTSIDE },
  /** A list or card of its own. */
  card: { inset: -OUTSIDE, borderRadius: radius.md + OUTSIDE },
  /** A field for several lines. */
  box: { inset: -OUTSIDE, borderRadius: radius.lg + OUTSIDE },
  /** A line of a card or menu, which cuts off what stands out. */
  row: { inset: GAP, borderRadius: radius.md - GAP },
} as const;
export type GuideShape = keyof typeof SHAPES;

/** The window or menu has finished opening. */
const SETTLED = 350;

type Props = {
  at: StepId | readonly StepId[];
  shape: GuideShape;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * What to tap or fill in now: a frame that breathes while the guide waits for this step. It
 * must wrap the control alone, without its margins, and scrolls into view by itself.
 */
export function GuideTarget({ at, shape, children, style }: Props) {
  const active = useCurrentStep(at) !== null;
  const ref = useRef<ComponentRef<typeof View>>(null);
  const reveal = useContext(RevealContext);
  useEffect(() => {
    if (!active || !reveal) return;
    const timer = setTimeout(() => {
      if (ref.current) reveal(ref.current);
    }, SETTLED);
    return () => clearTimeout(timer);
  }, [active, reveal]);
  return (
    <View ref={ref} style={style}>
      {children}
      {active ? <Ring shape={shape} /> : null}
    </View>
  );
}

function Ring({ shape }: { shape: GuideShape }) {
  const theme = useTheme();
  const strength = useSharedValue(1);
  useEffect(() => {
    strength.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
    return () => cancelAnimation(strength);
  }, [strength]);
  const breathing = useAnimatedStyle(() => ({ opacity: strength.value }));
  return (
    <Animated.View
      testID="guide-ring"
      style={[styles.ring, SHAPES[shape], { borderColor: theme.colors.tertiary }, breathing]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: LINE, pointerEvents: 'none' },
});
