import { router, Stack } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { useAtlas } from '@/features/atlas/useAtlas';
import { DietProfileSection } from '@/features/diets/DietProfileSection';
import { ProfileAvatar } from '@/features/profile/ProfileAvatar';
import { TopRecipes } from '@/features/profile/TopRecipes';
import { useTerms } from '@/features/recipes/useTerms';
import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { CardGroup, ListRow, Section } from '@/ui';

/** Who cooks here. Stays on the phone; every part is optional. */
export default function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { language, placeName } = useAtlas();
  const { label } = useTerms();
  const profile = useDbQuery(getProfile);
  const list = (parts: readonly string[]) => parts.join(', ');
  const origin = profile.originCountry
    ? [
        profile.originPlaceId ? placeName(profile.originPlaceId) : null,
        countryName(profile.originCountry, language),
      ].flatMap((part) => part ?? [])
    : [];
  const facts = [
    {
      key: 'homeCountry',
      icon: 'home-outline',
      value: profile.homeCountry ? countryName(profile.homeCountry, language) : '',
    },
    { key: 'originCountry', icon: 'map-marker-outline', value: list(origin) },
    {
      key: 'languages',
      icon: 'translate',
      value: list(profile.languages.map((code) => t(`language.${code}`))),
    },
    { key: 'cuisines', icon: 'silverware-fork-knife', value: list(profile.cuisines.map(label)) },
    {
      key: 'level',
      icon: 'chef-hat',
      value: profile.level ? t(`profile.levels.${profile.level}`) : '',
    },
  ] as const;
  const known = facts.filter((fact) => fact.value !== '');
  const edit = () => router.push('/profile/edit');

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('profile.title') }} />
      <View style={styles.head}>
        <ProfileAvatar profile={profile} size={112} />
        {profile.name ? (
          <Text variant="headlineSmall" style={styles.center}>
            {profile.name}
          </Text>
        ) : null}
        <Text
          variant="bodyLarge"
          style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
          testID="profile-about"
        >
          {profile.about || t('profile.private')}
        </Text>
        <Button mode="contained-tonal" icon="pencil-outline" onPress={edit} testID="profile-edit">
          {t('profile.edit')}
        </Button>
      </View>

      <Section title={t('profile.top.title')}>
        <TopRecipes />
      </Section>

      <View style={styles.cards}>
        {known.length > 0 ? (
          <CardGroup title={t('profile.aboutMe')} testID="profile-facts">
            {known.map((fact, index) => (
              <ListRow
                key={fact.key}
                divider={index > 0}
                icon={fact.icon}
                title={fact.value}
                description={t(`profile.fields.${fact.key}`)}
              />
            ))}
          </CardGroup>
        ) : null}
        <DietProfileSection />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xl },
  head: { alignItems: 'center', gap: 12, padding: spacing.md },
  center: { textAlign: 'center' },
  cards: { padding: spacing.md, paddingTop: spacing.lg, gap: 20 },
});
