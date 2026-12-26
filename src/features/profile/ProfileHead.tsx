import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { Profile } from '@/db/repositories/profile';
import { useAiAccess } from '@/features/account/useAiAccess';
import { spacing, unlimitedColor } from '@/theme';

import { ProfileAvatar } from './ProfileAvatar';

/** Photo, name, kind of account and the line about oneself. */
export function ProfileHead({
  profile,
  children,
}: {
  profile: Pick<Profile, 'name' | 'photo' | 'about'>;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { unlimited } = useAiAccess();
  const violet = unlimitedColor(theme);
  return (
    <View style={styles.head}>
      <View style={unlimited && styles.ringed}>
        <ProfileAvatar profile={profile} size={112} />
      </View>
      {profile.name ? (
        <Text variant="headlineSmall" style={styles.center}>
          {profile.name}
        </Text>
      ) : null}
      {unlimited ? (
        <View style={styles.plan}>
          <Icon source="creation" size={18} color={violet} />
          <Text variant="labelLarge" style={{ color: violet }} testID="profile-plan">
            {t('settings.account.unlimited')}
          </Text>
        </View>
      ) : null}
      <Text
        variant="bodyLarge"
        style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
        testID="profile-about"
      >
        {profile.about || t('profile.private')}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 12, padding: spacing.md, paddingTop: spacing.lg },
  /** Room for the ring, which lies outside the photo. */
  ringed: { marginBottom: spacing.sm },
  center: { textAlign: 'center' },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
