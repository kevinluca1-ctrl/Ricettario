import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PhotoRow } from '@/db/repositories/recipes';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';

const HEIGHT = 200;

/** Width of a strip tile for the photo's aspect, within sensible bounds. */
function tileWidth(photo: PhotoRow): number {
  const aspect = photo.width && photo.height ? photo.width / photo.height : 4 / 3;
  return Math.round(Math.min(Math.max(aspect, 0.75), 1.6) * HEIGHT);
}

/**
 * The photos of the current step in cooking mode: large list thumbnails in a strip;
 * tapping one opens the full photo.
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
                source={{ uri: resolvePhotoUri(photo.thumbUri ?? photo.uriLocal) }}
                style={[styles.tile, { width: tileWidth(photo) }]}
                contentFit="cover"
              />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <PhotoViewer
        photos={photos.map((photo) => ({ key: photo.id, uri: resolvePhotoUri(photo.uriLocal) }))}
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
