import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AutoBackupSection } from '@/features/backup/AutoBackupSection';
import { BackupSection } from '@/features/backup/BackupSection';
import { PhotoHealthSection } from '@/features/photos/PhotoHealthSection';
import { CardGroup, ListRow } from '@/ui';

export function DataSettings() {
  const { t } = useTranslation();
  return (
    <CardGroup title={t('settings.backup.dataTitle')}>
      <BackupSection />
      <AutoBackupSection />
      <PhotoHealthSection />
      <ListRow
        divider
        icon="delete-outline"
        title={t('trash.title')}
        description={t('trash.entry')}
        onPress={() => router.push('/trash')}
        testID="settings-trash"
      />
    </CardGroup>
  );
}
