import { router } from 'expo-router';

import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { Card, ListRow } from '@/ui';

import { ProfileAvatar } from './ProfileAvatar';

/** Top of Settings: who uses the app, or the invitation to say so. */
export function ProfileCard() {
  const { t } = useTranslation();
  const profile = useDbQuery(getProfile);
  return (
    <Card>
      <ListRow
        start={<ProfileAvatar profile={profile} size={48} />}
        title={profile.name || t('profile.title')}
        description={profile.about || t('profile.entry')}
        onPress={() => router.push('/profile')}
        testID="settings-profile"
      />
    </Card>
  );
}
