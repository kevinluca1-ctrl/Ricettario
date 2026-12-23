import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PhotoRow } from '@/db/repositories/recipes';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { isWide, rowWidth } from '@/lib/photoSize';
import { radius, spacing } from '@/theme';

const HEIGHT = 200;

/**
 * The photos of the current step in cooking mode: whole and large in a row that scrolls
 * sideways; tapping one opens it on the full screen.
 */
export function StepPhotos({ photos }: { photos: PhotoRow[] }) {
  const { t } = useTranslation('recipes');
  const [viewing, setViewing] = useState<number | null>(null);
  if (photos.length === 0) return null;

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.strip}>
          {photos.map((photo, index) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              onPress={() => setViewing(index)}
              accessibilityLabel={t('photos.open', { index: index + 1 })}
              testID={`cook-step-photo-${index}`}
            >
              <Image
                // The small copy of a wide photo has too few lines for this height.
                source={{
                  uri: resolvePhotoUri(
                    isWide(photo) ? photo.uriLocal : (photo.thumbUri ?? photo.uriLocal),
                  ),
                }}
                style={[styles.tile, { width: rowWidth(photo, HEIGHT) }]}
                contentFit="cover"
                testID={`cook-step-image-${index}`}
              />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <PhotoViewer
        photos={photos.map((photo) => ({
          key: photo.id,
          uri: resolvePhotoUri(photo.uriLocal),
          wide: isWide(photo),
        }))}
        index={viewing}
        onClose={() => setViewing(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: spacing.sm },
  tile: { height: HEIGHT, borderRadius: radius.md },
});
