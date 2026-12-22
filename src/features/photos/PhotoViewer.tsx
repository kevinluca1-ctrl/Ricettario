import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { IconButton } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { palette, spacing } from '@/theme';

export type ViewerPhoto = {
  key: string;
  uri: string;
  /** Much wider than high: shown turned on an upright screen, where it is far larger. */
  wide?: boolean;
};

type Props = {
  photos: readonly ViewerPhoto[];
  /** Photo to show first; null hides the viewer. */
  index: number | null;
  onClose: () => void;
  /** Extra buttons in the top bar for the photo on screen. */
  renderActions?: (index: number) => ReactNode;
  /** Shown at the bottom for the photo on screen, e.g. its credit line. */
  renderFooter?: (index: number) => ReactNode;
};

/** Full-screen photos on black; swipe sideways between them. */
export function PhotoViewer({ index, ...rest }: Props) {
  return (
    <Modal visible={index !== null} onRequestClose={rest.onClose} animationType="fade">
      {index !== null ? <ViewerPages key={index} start={index} {...rest} /> : null}
    </Modal>
  );
}

function ViewerPages({
  photos,
  start,
  onClose,
  renderActions,
  renderFooter,
}: Omit<Props, 'index'> & { start: number }) {
  const { t } = useTranslation('recipes');
  const { width, height } = useWindowDimensions();
  const [current, setCurrent] = useState(start);

  return (
    <View style={styles.viewer}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: start * width, y: 0 }}
        onMomentumScrollEnd={(event) =>
          setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))
        }
      >
        {photos.map((photo) =>
          photo.wide && height > width ? (
            <View key={photo.key} style={[styles.turned, { width, height }]}>
              <Image
                source={{ uri: photo.uri }}
                style={[styles.quarterTurn, { width: height - 2 * TURNED_MARGIN, height: width }]}
                contentFit="contain"
                testID="photo-viewer-turned"
              />
            </View>
          ) : (
            <Image
              key={photo.key}
              source={{ uri: photo.uri }}
              style={[styles.page, { width }]}
              contentFit="contain"
            />
          ),
        )}
      </ScrollView>
      <View style={styles.bar}>
        <IconButton
          icon="close"
          iconColor={palette.white}
          onPress={onClose}
          accessibilityLabel={t('photos.close')}
          testID="photo-viewer-close"
        />
        {photos.length > 1 ? (
          <Text style={styles.position}>
            {t('photos.position', { current: current + 1, total: photos.length })}
          </Text>
        ) : null}
        <View style={styles.actions}>{renderActions?.(current)}</View>
      </View>
      {renderFooter?.(current)}
    </View>
  );
}

/** Keeps a turned photo clear of the buttons at the top and the edge below. */
const TURNED_MARGIN = 88;

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: palette.black },
  page: { flex: 1 },
  turned: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  quarterTurn: { transform: [{ rotate: '90deg' }] },
  bar: {
    position: 'absolute',
    top: spacing.xl,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  position: { color: palette.white, fontSize: 16 },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
