import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Dialog,
  List,
  Portal,
  Snackbar,
  Text,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { BackupError, type OpenedBackup } from '@/db/backup/backup';
import { useDb, useDbRefresh } from '@/db/DatabaseProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';
import { spacing } from '@/theme';
import { exportBackup, pickBackup, restoreBackup } from './backupFiles';

type Busy = 'exporting' | 'restoring' | null;

function errorKey(error: unknown) {
  return error instanceof BackupError ? error.reason : 'unknown';
}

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
      setMessage(t('settings.backup.exported', counts));
    } catch (error) {
      setMessage(t(`settings.backup.errors.${errorKey(error)}`));
    } finally {
      setBusy(null);
    }
  };

  const onPick = async () => {
    try {
      const backup = await pickBackup();
      if (backup) setPending(backup);
    } catch (error) {
      setMessage(t(`settings.backup.errors.${errorKey(error)}`));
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
      setMessage(t(`settings.backup.errors.${errorKey(error)}`));
    } finally {
      refresh();
      setBusy(null);
    }
  };

  return (
    <List.Section>
      <List.Subheader>{t('settings.backup.title')}</List.Subheader>
      <View style={styles.body}>
        <Text variant="bodyMedium" style={styles.muted}>
          {t('settings.backup.description')}
        </Text>
        <Text variant="bodySmall" style={styles.muted}>
          {lastBackupAt
            ? t('settings.backup.lastBackup', { date: formatDate(lastBackupAt) })
            : t('settings.backup.never')}
        </Text>
        <Button
          mode="contained"
          icon="archive-arrow-down-outline"
          onPress={onExport}
          disabled={busy !== null}
          testID="backup-export"
        >
          {t('settings.backup.export')}
        </Button>
        <Button
          mode="outlined"
          icon="archive-arrow-up-outline"
          onPress={onPick}
          disabled={busy !== null}
          testID="backup-restore"
        >
          {t('settings.backup.restore')}
        </Button>
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator size="small" />
            <Text variant="bodySmall">{t(`settings.backup.${busy}`)}</Text>
          </View>
        ) : null}
      </View>

      <Portal>
        <Dialog visible={pending !== null} onDismiss={() => setPending(null)}>
          <Dialog.Title>{t('settings.backup.confirmTitle')}</Dialog.Title>
          <Dialog.Content>
            {pending ? (
              <Text variant="bodyMedium">
                {t('settings.backup.confirmBody', {
                  date: formatDate(pending.manifest.createdAt),
                  ...pending.manifest.counts,
                })}
              </Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPending(null)}>{t('settings.backup.cancel')}</Button>
            <Button onPress={onConfirmRestore} testID="backup-confirm-restore">
              {t('settings.backup.confirm')}
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={5000}>
          {message ?? ''}
        </Snackbar>
      </Portal>
    </List.Section>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.md, gap: spacing.sm },
  muted: { opacity: 0.75 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
