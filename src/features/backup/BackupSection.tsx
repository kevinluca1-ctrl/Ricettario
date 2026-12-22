import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Portal, Snackbar, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { OpenedBackup } from '@/db/backup/backup';
import { useDb, useDbRefresh } from '@/db/DatabaseProvider';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { useLanguage } from '@/i18n/LanguageProvider';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';
import { spacing } from '@/theme';
import { ConfirmDialog, ListRow } from '@/ui';
import { backupErrorKey } from './backupErrors';
import { exportBackup, pickBackup, restoreBackup } from './backupFiles';

type Busy = 'exporting' | 'restoring' | null;

const LINE_BREAK = '\n';

/** Rows of the settings card "Your data": make a backup, and put one back. */
export function BackupSection() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const db = useDb();
  const refresh = useDbRefresh();
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<OpenedBackup | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);

  useEffect(() => {
    void readSetting(SETTING_KEYS.lastBackupAt).then((value) => {
      if (value) setLastBackupAt(Number(value));
    });
  }, []);

  useGuideFact('exported', lastBackupAt !== null);

  const formatDate = (ms: number) =>
    new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(ms),
    );

  const onExport = async () => {
    setBusy('exporting');
    try {
      const counts = await exportBackup(db);
      const now = Date.now();
      setLastBackupAt(now);
      await writeSetting(SETTING_KEYS.lastBackupAt, String(now));
      const created = t('settings.backup.exported', counts);
      setMessage(
        counts.missing > 0
          ? `${created} ${t('settings.backup.missingLeftOut', { count: counts.missing })}`
          : created,
      );
    } catch (error) {
      setMessage(t(`settings.backup.errors.${backupErrorKey(error)}`));
    } finally {
      setBusy(null);
    }
  };

  const onPick = async () => {
    try {
      const backup = await pickBackup();
      if (backup) setPending(backup);
    } catch (error) {
      setMessage(t(`settings.backup.errors.${backupErrorKey(error)}`));
    }
  };

  const onConfirmRestore = async () => {
    const backup = pending;
    setPending(null);
    if (!backup) return;
    setBusy('restoring');
    try {
      await restoreBackup(db, backup);
      setMessage(t('settings.backup.restored', backup.manifest.counts));
    } catch (error) {
      setMessage(t(`settings.backup.errors.${backupErrorKey(error)}`));
    } finally {
      refresh();
      setBusy(null);
    }
  };

  return (
    <>
      <GuideTarget at="backup.make" shape="row">
        <ListRow
          plain
          icon="archive-arrow-down-outline"
          title={t('settings.backup.export')}
          description={[
            t('settings.backup.description'),
            lastBackupAt
              ? t('settings.backup.lastBackup', { date: formatDate(lastBackupAt) })
              : t('settings.backup.never'),
          ].join(LINE_BREAK)}
          disabled={busy !== null}
          onPress={() => void onExport()}
          testID="backup-export"
        />
      </GuideTarget>
      <ListRow
        plain
        divider
        icon="archive-arrow-up-outline"
        title={t('settings.backup.restore')}
        description={t('settings.backup.restoreHint')}
        disabled={busy !== null}
        onPress={() => void onPick()}
        testID="backup-restore"
      />
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator size="small" />
          <Text variant="bodySmall">{t(`settings.backup.${busy}`)}</Text>
        </View>
      ) : null}
      <ConfirmDialog
        visible={pending !== null}
        title={t('settings.backup.confirmTitle')}
        body={
          pending
            ? t('settings.backup.confirmBody', {
                date: formatDate(pending.manifest.createdAt),
                ...pending.manifest.counts,
              })
            : ''
        }
        cancelLabel={t('settings.backup.cancel')}
        confirmLabel={t('settings.backup.confirm')}
        onCancel={() => setPending(null)}
        onConfirm={onConfirmRestore}
        confirmTestID="backup-confirm-restore"
      />
      <Portal>
        <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={5000}>
          {message ?? ''}
        </Snackbar>
      </Portal>
    </>
  );
}

const styles = StyleSheet.create({
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
  },
});
