import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { photoFileExists } from '@/lib/photoFiles';
import { ListRow } from '@/ui';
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
    <>
      <ListRow
        divider
        plain
        icon="image-check-outline"
        title={t('settings.photos.check')}
        description={
          health.thumbnailPending + health.thumbnailFileMissing + health.photoMissing === 0
            ? t('settings.photos.fine', { count: health.total })
            : t('settings.photos.summary', {
                total: health.total,
                pending: health.thumbnailPending,
                thumbs: health.thumbnailFileMissing,
                photos: health.photoMissing,
              })
        }
        onPress={check}
        testID="photo-health-check"
      />
      <ListRow
        divider
        plain
        icon="image-refresh-outline"
        title={t('settings.photos.repair')}
        description={repaired ? t('settings.photos.repaired') : undefined}
        onPress={repair}
        testID="photo-health-repair"
      />
    </>
  );
}
