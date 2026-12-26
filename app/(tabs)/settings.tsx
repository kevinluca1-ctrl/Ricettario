import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { ProfileCard } from '@/features/profile/ProfileCard';
import { LegalRow } from '@/features/settings/LegalRow';
import { SETTINGS_SECTIONS, settingsHref } from '@/features/settings/sections';
import { spacing } from '@/theme';
import { Card, CardGroup, ListRow, Wordmark } from '@/ui';
import { useUpdate } from '@/features/updates/updates';

/** A short list of topics; what belongs to one is a tap away on a page of its own. */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { t: tg } = useTranslation('guide');
  const { t: tn } = useTranslation('news');
  const theme = useTheme();
  const { release } = useUpdate();
  const { unlimited } = useAiAccess();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ProfileCard />

      <CardGroup title={t('settings.sections.help')}>
        <ListRow
          icon="school-outline"
          title={tg('title')}
          description={tg('entry')}
          onPress={() => router.push('/guide')}
          testID="settings-guide"
        />
        <ListRow
          divider
          icon="map-marker-path"
          title={t('settings.about.tour')}
          description={t('settings.about.tourDescription')}
          onPress={() => router.push('/tour')}
          testID="settings-tour"
        />
        <ListRow
          divider
          icon="new-box"
          title={tn('title')}
          description={tn('entry')}
          onPress={() => router.push('/news')}
          testID="settings-news"
        />
        {unlimited ? (
          <ListRow
            divider
            icon="message-text-outline"
            title={t('feedback.title')}
            description={t('feedback.entry')}
            onPress={() => router.push('/feedback')}
            testID="settings-feedback"
          />
        ) : null}
      </CardGroup>

      <CardGroup title={t('settings.sections.title')}>
        {SETTINGS_SECTIONS.filter(({ key }) => key !== 'about').map(({ key, icon }, index) => (
          <ListRow
            key={key}
            divider={index > 0}
            icon={icon}
            title={t(`settings.sections.${key}.title`)}
            description={t(`settings.sections.${key}.hint`)}
            onPress={() => router.push(settingsHref(key))}
            testID={`settings-${key}`}
          />
        ))}
      </CardGroup>

      <Card>
        <ListRow
          icon="shield-lock-outline"
          title={t('privacy.title')}
          description={t('privacy.entry')}
          onPress={() => router.push('/privacy')}
          testID="settings-privacy"
        />
        <LegalRow divider />
        <ListRow
          divider
          icon="information-outline"
          title={t('settings.sections.about.title')}
          description={
            release
              ? t('update.available', { version: release.version })
              : t('settings.sections.about.hint')
          }
          onPress={() => router.push(settingsHref('about'))}
          testID="settings-about"
        />
      </Card>

      <View style={styles.dedication} testID="settings-dedication">
        <Wordmark width={180} />
        <Icon source="heart" size={22} color={theme.colors.primary} />
        <Text variant="titleMedium" style={styles.center}>
          {t('settings.about.dedication')}
        </Text>
        <Text
          variant="bodyMedium"
          style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
        >
          {t('settings.about.dedicationBody')}
        </Text>
      </View>
      <Text
        variant="bodySmall"
        style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
        testID="settings-copyright"
      >
        {COPYRIGHT}
      </Text>
    </ScrollView>
  );
}

/** A name and a year: the same in every language. */
const COPYRIGHT = '© KEVIN L. FULKS-ANGIUS · 2026';

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  dedication: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  center: { alignSelf: 'stretch', textAlign: 'center' },
});
