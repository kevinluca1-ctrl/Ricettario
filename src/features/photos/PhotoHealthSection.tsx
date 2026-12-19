import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { photoFileExists } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { photoFilesChanged } from './photoFilesRevision';
import { photoHealth, repairThumbnails, type PhotoHealth } from './photoHealth';

/** Settings: what is wrong with the photo files, and a button that makes list thumbnails again. */
export function PhotoHealthSection() {
  const { t } = useTranslation();
  const db = useDb();
  const mutate = useDbMutation();
  const [health, setHealth] = useState<PhotoHealth>(() => photoHealth(db, photoFileExists));
  const [repaired, setRepaired] = useState(false);

  const check = () => setHealth(photoHealth(db, photoFileExists));

  const repair = () => {
    mutate((tx) => repairThumbnails(tx, photoFileExists));
    photoFilesChanged();
    setRepaired(true);
    check();
  };

  return (
    <List.Section>
      <List.Subheader>{t('settings.photos.title')}</List.Subheader>
      <View style={styles.body}>
        <Text variant="bodyMedium" testID="photo-health-summary">
          {t('settings.photos.summary', {
            total: health.total,
            pending: health.thumbnailPending,
            thumbs: health.thumbnailFileMissing,
            photos: health.photoMissing,
          })}
        </Text>
        {repaired ? <Text variant="bodySmall">{t('settings.photos.repaired')}</Text> : null}
        <View style={styles.buttons}>
          <Button mode="outlined" onPress={check} testID="photo-health-check">
            {t('settings.photos.check')}
          </Button>
          <Button mode="contained-tonal" onPress={repair} testID="photo-health-repair">
            {t('settings.photos.repair')}
          </Button>
        </View>
      </View>
    </List.Section>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.md, gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
