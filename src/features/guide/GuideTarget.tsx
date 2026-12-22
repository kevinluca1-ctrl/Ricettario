import { useEffect, type ReactNode } from 'react';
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

import type { ChapterId, StepKey } from './chapters';
import { useIsStep } from './store';

type Props<C extends ChapterId> = {
  chapter: C;
  step: StepKey<C>;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Corner of the ring, to fit what it goes around. */
  round?: number;
  /** Inside the edge, for a row of a card, which cuts off what stands out. */
  inside?: boolean;
};

/** What to tap or fill in now: a ring that breathes while the guide waits for this step. */
export function GuideTarget<C extends ChapterId>({
  chapter,
  step,
  children,
  style,
  round = radius.lg,
  inside = false,
}: Props<C>) {
  const active = useIsStep(chapter, step);
  return (
    <View style={style}>
      {children}
      {active ? <Ring round={round} gap={inside ? -3 : 5} /> : null}
    </View>
  );
}

function Ring({ round, gap }: { round: number; gap: number }) {
  const theme = useTheme();
  const strength = useSharedValue(1);
  useEffect(() => {
    strength.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true);
    return () => cancelAnimation(strength);
  }, [strength]);
  const breathing = useAnimatedStyle(() => ({ opacity: strength.value }));
  return (
    <Animated.View
      testID="guide-ring"
      style={[
        styles.ring,
        { inset: -gap, borderColor: theme.colors.tertiary, borderRadius: round + gap },
        breathing,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderWidth: 3,
    pointerEvents: 'none',
  },
});
