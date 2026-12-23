import { useEffect } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  ProgressBar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { momentOf } from '@/lib/days';
import { RELEASES_URL } from '@/lib/project';
import { spacing } from '@/theme';
import { CardGroup, ListRow, SwitchRow } from '@/ui';

import { canInstall } from './installer';
import { megabytes, type Release } from './release';
import {
  cancelDownload,
  checkForUpdate,
  installedVersion,
  installUpdate,
  loadKnownUpdate,
  useUpdate,
} from './updates';

/** Version of the app, and the way to the next one. */
export function UpdateSection() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { updateCheck, setPreference } = usePreferences();
  const { checking, unreachable, checkedAt, release } = useUpdate();

  useEffect(() => {
    void loadKnownUpdate();
  }, []);

  const status = checking
    ? t('update.checking')
    : unreachable
      ? t('update.unreachable')
      : release
        ? t('update.available', { version: release.version })
        : checkedAt
          ? t('update.current', { time: momentOf(checkedAt, language) })
          : t('update.never');

  return (
    <CardGroup title={t('settings.about.version', { version: installedVersion() })}>
      {release ? <NewVersion release={release} /> : null}
      <ListRow
        divider={release !== null}
        icon="cellphone-arrow-down"
        title={t('update.check')}
        description={status}
        end={checking ? <ActivityIndicator size={20} /> : undefined}
        plain
        disabled={checking}
        onPress={() => void checkForUpdate()}
        testID="update-check"
      />
      <SwitchRow
        divider
        icon="calendar-refresh-outline"
        title={t('update.automatic')}
        description={t('update.automaticDescription')}
        value={updateCheck}
        onChange={(value) => setPreference('updateCheck', value)}
        testID="toggle-update-check"
      />
      <ListRow
        divider
        icon="history"
        title={t('update.history')}
        description={t('update.historyDescription')}
        onPress={() => void Linking.openURL(RELEASES_URL)}
        testID="update-history"
      />
    </CardGroup>
  );
}

function NewVersion({ release }: { release: Release }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { download } = useUpdate();
  const direct = release.apk !== null && canInstall();
  return (
    <View
      style={[styles.offer, { backgroundColor: theme.colors.secondaryContainer }]}
      testID="update-offer"
    >
      <Text variant="titleMedium" style={{ color: theme.colors.onSecondaryContainer }}>
        {t('update.available', { version: release.version })}
      </Text>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSecondaryContainer }}>
        {t(direct ? 'update.body' : 'update.bodyBrowser')}
      </Text>
      {download.step === 'loading' ? (
        <>
          <ProgressBar
            progress={download.share}
            accessibilityLabel={t('update.loading', { percent: Math.round(download.share * 100) })}
          />
          <View style={styles.row}>
            <Text variant="bodySmall" style={styles.flex} testID="update-progress">
              {t('update.loading', { percent: Math.round(download.share * 100) })}
            </Text>
            <Button onPress={cancelDownload} testID="update-cancel">
              {t('update.cancel')}
            </Button>
          </View>
        </>
      ) : (
        <>
          {download.step === 'failed' ? (
            <HelperText type="error" padding="none" testID="update-failed">
              {t('update.failed')}
            </HelperText>
          ) : null}
          <Button
            mode="contained"
            icon={direct ? 'download' : 'open-in-new'}
            onPress={() => void (direct ? installUpdate() : Linking.openURL(release.page))}
            testID="update-install"
          >
            {direct && release.apk
              ? download.step === 'ready'
                ? t('update.install')
                : t('update.download', { size: megabytes(release.apk.size) })
              : t('update.openPage')}
          </Button>
          {direct ? (
            <Button
              icon="open-in-new"
              onPress={() => void Linking.openURL(release.page)}
              testID="update-news"
            >
              {t('update.news')}
            </Button>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
