import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { Button, Surface, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { photoCredit } from '@/features/photos/credit';
import { COVER_ASPECT } from '@/features/photos/crop';
import { radius, spacing } from '@/theme';

import { imageHeaders } from '../online/commonsClient';
import type { CommonsPhoto } from '../online/commons';

type Props = {
  photo: CommonsPhoto;
  busy: boolean;
  failed: boolean;
  onUse: () => void;
  onDismiss: () => void;
};

/** A Commons photo offered as cover, with its credit. Nothing is added until "Use". */
export function SuggestedPhotoCard({ photo, busy, failed, onUse, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const credit = photoCredit(photo.attribution);
  const source = t('photos.credit.source.wikimedia');
  const creditText = credit?.credit
    ? t('photos.credit.line', { credit: credit.credit, source })
    : source;

  return (
    <Surface elevation={1} style={styles.card} testID="suggested-photo">
      <Image
        source={{ uri: photo.downloadUrl, headers: imageHeaders() }}
        style={styles.image}
        contentFit="cover"
        accessibilityLabel={t('photos.suggested.title')}
      />
      <View style={styles.body}>
        <Text variant="titleSmall">{t('photos.suggested.title')}</Text>
        <Text variant="bodySmall">{t('photos.suggested.body')}</Text>
        <Text variant="bodySmall" style={styles.credit} testID="suggested-photo-credit">
          {creditText}
        </Text>
        {failed ? (
          <Text variant="bodySmall" testID="suggested-photo-failed">
            {t('photos.suggested.failed')}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button onPress={onDismiss} disabled={busy} testID="suggested-photo-dismiss">
            {t('photos.suggested.dismiss')}
          </Button>
          <Button
            mode="contained-tonal"
            icon="image-check-outline"
            onPress={onUse}
            loading={busy}
            disabled={busy}
            testID="suggested-photo-use"
          >
            {t('photos.suggested.use')}
          </Button>
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { margin: spacing.md, borderRadius: radius.md, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: COVER_ASPECT },
  body: { padding: spacing.md, gap: spacing.xs },
  credit: { opacity: 0.75 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
});
