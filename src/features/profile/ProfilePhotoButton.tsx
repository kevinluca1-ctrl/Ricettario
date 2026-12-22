import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import { setProfilePhoto, type Profile } from '@/db/repositories/profile';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { deletePhotoFiles, type StoredPhoto } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { ActionSheet } from '@/ui';

import { ProfileAvatar } from './ProfileAvatar';

/** The photo with a button to take, pick or remove one. A photo is saved at once. */
export function ProfilePhotoButton({ profile }: { profile: Pick<Profile, 'name' | 'photo'> }) {
  const { t } = useTranslation();
  const { t: tr } = useTranslation('recipes');
  const mutate = useDbMutation();
  const [open, setOpen] = useState(false);
  const save = useCallback(
    (photo: StoredPhoto | null) => {
      const old = mutate((db) => setProfilePhoto(db, photo));
      if (old) deletePhotoFiles([old]);
    },
    [mutate],
  );
  const { fromCamera, fromGallery, importing, error } = usePhotoPicker(
    useCallback((photos) => save(photos[0] ?? null), [save]),
    { round: true },
  );
  return (
    <View style={styles.wrap}>
      <ProfileAvatar profile={profile} size={112} />
      {importing > 0 ? (
        <ActivityIndicator />
      ) : (
        <Button icon="camera-outline" onPress={() => setOpen(true)} testID="profile-photo-edit">
          {profile.photo ? t('profile.photo.change') : t('profile.photo.add')}
        </Button>
      )}
      {error ? <HelperText type="error">{tr(`photos.${error}`)}</HelperText> : null}
      <ActionSheet
        visible={open}
        onDismiss={() => setOpen(false)}
        title={t('profile.photo.title')}
        groups={[
          [
            {
              key: 'camera',
              icon: 'camera-outline',
              title: tr('photos.camera'),
              onPress: () => void fromCamera(),
            },
            {
              key: 'gallery',
              icon: 'image-outline',
              title: tr('photos.gallery'),
              onPress: () => void fromGallery(),
              testID: 'profile-photo-gallery',
            },
            ...(profile.photo
              ? [
                  {
                    key: 'remove',
                    icon: 'delete-outline',
                    title: t('profile.photo.remove'),
                    destructive: true,
                    onPress: () => save(null),
                    testID: 'profile-photo-remove',
                  },
                ]
              : []),
          ],
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs },
});
