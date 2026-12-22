import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  IconButton,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { isWide, rowWidth } from '@/lib/photoSize';
import { radius, spacing } from '@/theme';
import type { StepPhotoInput } from '../../schema';

type Props = {
  photos: StepPhotoInput[];
  onChange: (photos: StepPhotoInput[]) => void;
  /** Files stored by this field; the form deletes them again if they are never saved. */
  onStored: (paths: string[]) => void;
};

/** Photos of one step, for cooking mode: thumbnails plus camera and gallery buttons. */
export function StepPhotosField({ photos, onChange, onStored }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [viewing, setViewing] = useState<number | null>(null);
  const { fromCamera, fromGallery, importing, error } = usePhotoPicker((stored: StoredPhoto[]) => {
    onStored(stored.map((photo) => photo.path));
    onChange([
      ...photos,
      ...stored.map((photo) => ({
        path: photo.path,
        thumbPath: photo.thumbPath,
        width: photo.width,
        height: photo.height,
      })),
    ]);
  });

  return (
    <View style={styles.field}>
      <Text variant="labelLarge">{t('form.stepDialog.photos')}</Text>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('form.stepDialog.photosHint')}
      </Text>
      {photos.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.strip}>
            {photos.map((photo, index) => (
              <View key={photo.id ?? photo.path}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setViewing(index)}
                  accessibilityLabel={t('photos.open', { index: index + 1 })}
                >
                  <Image
                    source={{ uri: resolvePhotoUri(photo.thumbPath ?? photo.path) }}
                    style={[styles.thumb, isWide(photo) && { width: rowWidth(photo, THUMB) }]}
                    contentFit="cover"
                  />
                </Pressable>
                <IconButton
                  icon="close"
                  size={14}
                  mode="contained"
                  style={styles.remove}
                  accessibilityLabel={t('form.stepDialog.removePhoto', { index: index + 1 })}
                  onPress={() => onChange(photos.filter((_, i) => i !== index))}
                  testID={`step-photo-remove-${index}`}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
      {importing > 0 ? (
        <View style={styles.importing}>
          <ActivityIndicator size="small" />
          <Text variant="bodySmall">{t('photos.importing', { count: importing })}</Text>
        </View>
      ) : (
        <View style={styles.buttons}>
          <Button
            mode="outlined"
            compact
            icon="camera-outline"
            onPress={() => void fromCamera()}
            testID="step-photo-camera"
          >
            {t('form.stepDialog.camera')}
          </Button>
          <Button
            mode="outlined"
            compact
            icon="image-multiple-outline"
            onPress={() => void fromGallery()}
            testID="step-photo-gallery"
          >
            {t('form.stepDialog.gallery')}
          </Button>
        </View>
      )}
      {error ? <HelperText type="error">{t(`photos.${error}`)}</HelperText> : null}
      <PhotoViewer
        photos={photos.map((photo) => ({
          key: photo.id ?? photo.path,
          uri: resolvePhotoUri(photo.path),
          wide: isWide(photo),
        }))}
        index={viewing}
        onClose={() => setViewing(null)}
      />
    </View>
  );
}

const THUMB = 72;

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  strip: { flexDirection: 'row', gap: spacing.sm },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm },
  remove: { position: 'absolute', top: spacing.xs, right: spacing.xs, margin: 0 },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  importing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
