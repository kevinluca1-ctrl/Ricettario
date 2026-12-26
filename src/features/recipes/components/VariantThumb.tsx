import { StyleSheet, View } from 'react-native';
import { Icon, useTheme } from 'react-native-paper';

import { photoCrop } from '@/db/repositories/photos';
import type { PhotoRow } from '@/db/repositories/recipes';

import { CroppedImage } from '@/features/photos/CroppedImage';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { radius } from '@/theme';

type Cover = Pick<
  PhotoRow,
  'uriLocal' | 'thumbUri' | 'width' | 'height' | 'cropX' | 'cropY' | 'cropW' | 'cropH'
>;

/** Small square cover of a recipe, with a plain sign when it has no photo. */
export function VariantThumb({ cover }: { cover: Cover | null }) {
  const theme = useTheme();
  if (!cover) {
    return (
      <View
        style={[styles.thumb, styles.empty, { backgroundColor: theme.colors.secondaryContainer }]}
      >
        <Icon source="silverware-fork-knife" size={22} color={theme.colors.onSecondaryContainer} />
      </View>
    );
  }
  return (
    <CroppedImage
      uri={resolvePhotoUri(cover.thumbUri ?? cover.uriLocal)}
      fallbackUri={resolvePhotoUri(cover.uriLocal)}
      size={{ width: cover.width, height: cover.height }}
      crop={photoCrop(cover)}
      aspect={1}
      style={styles.thumb}
    />
  );
}

const styles = StyleSheet.create({
  thumb: { width: 52, height: 52, borderRadius: radius.sm },
  empty: { alignItems: 'center', justifyContent: 'center' },
});
