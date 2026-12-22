import { useEffect } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { palette, radius } from '@/theme';

import { WELCOME_PHOTOS, type WelcomePhoto } from './photos';

const GAP = 10;
/** The photos are 400 x 500. */
const RATIO = 5 / 4;
/** Slow enough to stay background: one photo takes about nine seconds to pass. */
const MS_PER_PHOTO = 9000;

const COLUMNS: readonly (readonly WelcomePhoto[])[] = [
  ['pizza', 'soup', 'cake', 'tagliatelle', 'salad'],
  ['pancakes', 'bowl', 'penne', 'ramen', 'bread'],
  ['farfalle', 'toast', 'curry', 'noodles', 'beef'],
];

function Column({
  photos,
  width,
  down,
}: {
  photos: readonly WelcomePhoto[];
  width: number;
  down: boolean;
}) {
  const still = useReducedMotion();
  const progress = useSharedValue(0);
  const height = width * RATIO;
  const loop = photos.length * (height + GAP);

  useEffect(() => {
    if (still) return;
    progress.set(
      withRepeat(
        withTiming(1, { duration: photos.length * MS_PER_PHOTO, easing: Easing.linear }),
        -1,
      ),
    );
    return () => cancelAnimation(progress);
  }, [photos.length, progress, still]);

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateY: -loop * (down ? 1 - progress.get() : progress.get()) }],
  }));

  // Every photo twice: when the first set has left, the second stands where the first began.
  return (
    <Animated.View style={[styles.column, moving]}>
      {[...photos, ...photos].map((photo, index) => (
        <Image
          key={`${photo}-${index}`}
          source={WELCOME_PHOTOS[photo]}
          style={[styles.photo, { width, height }]}
          fadeDuration={0}
        />
      ))}
    </Animated.View>
  );
}

/** Dimmed food photos drifting past in three tilted columns. Decoration only. */
export function PhotoCollage() {
  const { width, height } = useWindowDimensions();
  // Wider than the screen, so that the tilted columns still reach every corner.
  const column = Math.max(width * 0.42, height * 0.17);
  return (
    <View
      style={styles.frame}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={styles.tilt}>
        {COLUMNS.map((photos, index) => (
          <Column key={photos[0]} photos={photos} width={column} down={index % 2 === 1} />
        ))}
      </View>
      <View style={styles.dim} />
      <View style={styles.fade} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: palette.night950 },
  tilt: {
    position: 'absolute',
    top: -120,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: GAP,
    transform: [{ rotate: '-6deg' }],
  },
  column: { gap: GAP },
  photo: { borderRadius: radius.md },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: palette.night950, opacity: 0.4 },
  // The text stands on the lower half: there the photos almost disappear.
  fade: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(to bottom, rgba(19,16,14,0.1) 0%, rgba(19,16,14,0.35) 40%, rgba(19,16,14,0.94) 78%)',
  },
});
