import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import type { Profile } from '@/db/repositories/profile';
import { CroppedImage } from '@/features/photos/CroppedImage';
import { useAiAccess } from '@/features/account/useAiAccess';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { radius, unlimitedColor } from '@/theme';

type Props = { profile: Pick<Profile, 'name' | 'photo'>; size: number };

/**
 * The round photo, else the first letter of the name, else a figure. An account of family and
 * friends has a ring around it; it lies outside the photo and takes no room.
 */
export function ProfileAvatar({ profile, size }: Props) {
  const theme = useTheme();
  const { unlimited } = useAiAccess();
  const { photo } = profile;
  const letter = [...profile.name.trim()][0]?.toLocaleUpperCase();
  const colour = theme.colors.onPrimaryContainer;
  const line = size > 60 ? 4 : 2.5;
  const circle = (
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
  if (!unlimited) return circle;
  return (
    <View>
      {circle}
      <View
        pointerEvents="none"
        style={[
          styles.ring,
          { inset: -2 * line, borderWidth: line, borderColor: unlimitedColor(theme) },
        ]}
        testID="profile-ring"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: radius.full },
});
