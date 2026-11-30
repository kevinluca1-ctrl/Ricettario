import { Image } from 'expo-image';
import { useMemo } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { palette, spacing } from '@/theme';
import {
  baseScale,
  centredCrop,
  COVER_ASPECT,
  cropFromTransform,
  isValidCrop,
  MAX_ZOOM,
  transformFromCrop,
  type Crop,
  type Size,
} from './crop';

type Props = {
  uri: string;
  image: Size;
  initialCrop: Crop | null;
  onCancel: () => void;
  onSave: (crop: Crop) => void;
};

/** Drag to move and pinch to zoom the photo inside the 4:3 cover frame. */
export function CropEditor({ uri, image, initialCrop, onCancel, onSave }: Props) {
  const { t } = useTranslation('recipes');
  const { width: screenWidth } = useWindowDimensions();
  const frame = useMemo(() => {
    const width = screenWidth - spacing.md * 2;
    return { width, height: width / COVER_ASPECT };
  }, [screenWidth]);

  const s0 = baseScale(image, frame);
  const start = transformFromCrop(
    isValidCrop(initialCrop) ? initialCrop : centredCrop(image, COVER_ASPECT),
    image,
    frame,
  );

  const scale = useSharedValue(start.scale);
  const tx = useSharedValue(start.tx);
  const ty = useSharedValue(start.ty);
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const drawnWidth = image.width * s0;
  const drawnHeight = image.height * s0;

  // Same rule as clampTransform, as a worklet: the photo always covers the frame.
  const clamp = (value: number, limit: number) => {
    'worklet';
    return Math.min(limit, Math.max(-limit, value));
  };
  const limits = (z: number) => {
    'worklet';
    return {
      x: Math.max(0, (drawnWidth * z - frame.width) / 2),
      y: Math.max(0, (drawnHeight * z - frame.height) / 2),
    };
  };

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.set(tx.get());
      startY.set(ty.get());
    })
    .onUpdate((event) => {
      const limit = limits(scale.get());
      tx.set(clamp(startX.get() + event.translationX, limit.x));
      ty.set(clamp(startY.get() + event.translationY, limit.y));
    });

  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.set(scale.get());
    })
    .onUpdate((event) => {
      scale.set(Math.min(MAX_ZOOM, Math.max(1, startScale.get() * event.scale)));
      const limit = limits(scale.get());
      tx.set(clamp(tx.get(), limit.x));
      ty.set(clamp(ty.get(), limit.y));
    });

  const gesture = Gesture.Simultaneous(pan, pinch);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  const reset = () => {
    scale.set(withTiming(1));
    tx.set(withTiming(0));
    ty.set(withTiming(0));
  };

  const save = () => {
    onSave(cropFromTransform({ scale: scale.get(), tx: tx.get(), ty: ty.get() }, image, frame));
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <Text variant="titleMedium" style={styles.title}>
          {t('photos.crop.title')}
        </Text>
        <GestureDetector gesture={gesture}>
          <View
            style={[styles.frame, { width: frame.width, height: frame.height }]}
            testID="crop-frame"
          >
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  width: drawnWidth,
                  height: drawnHeight,
                  left: (frame.width - drawnWidth) / 2,
                  top: (frame.height - drawnHeight) / 2,
                },
                imageStyle,
              ]}
            >
              <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="fill" />
            </Animated.View>
          </View>
        </GestureDetector>
        <Text variant="bodySmall" style={styles.hint}>
          {t('photos.crop.hint')}
        </Text>
        <View style={styles.actions}>
          <Button textColor={palette.white} onPress={onCancel}>
            {t('photos.crop.cancel')}
          </Button>
          <Button textColor={palette.white} icon="restore" onPress={reset}>
            {t('photos.crop.reset')}
          </Button>
          <Button mode="contained" onPress={save} testID="crop-save">
            {t('photos.crop.save')}
          </Button>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.black,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: { color: palette.white },
  frame: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: palette.white,
  },
  hint: { color: palette.grey300 },
  actions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
