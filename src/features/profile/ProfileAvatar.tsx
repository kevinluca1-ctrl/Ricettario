import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import type { Profile } from '@/db/repositories/profile';
import { CroppedImage } from '@/features/photos/CroppedImage';
import { resolvePhotoUri } from '@/lib/photoFiles';

type Props = { profile: Pick<Profile, 'name' | 'photo'>; size: number };

/** The round photo, else the first letter of the name, else a figure. */
export function ProfileAvatar({ profile, size }: Props) {
  const theme = useTheme();
  const { photo } = profile;
  const letter = [...profile.name.trim()][0]?.toLocaleUpperCase();
  const colour = theme.colors.onPrimaryContainer;
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.colors.primaryContainer,
        },
      ]}
    >
      {photo ? (
        <CroppedImage
          uri={resolvePhotoUri(photo.uriLocal)}
          size={photo}
          crop={null}
          aspect={1}
          style={{ width: size }}
          testID="profile-photo"
        />
      ) : letter ? (
        <Text style={{ color: colour, fontSize: size * 0.42, lineHeight: size * 0.56 }}>
          {letter}
        </Text>
      ) : (
        <Icon source="account-outline" size={size * 0.5} color={colour} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
