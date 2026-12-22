import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { useGuideFact } from '@/features/guide/store';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { BottomSheet, ConfirmDialog, ListRow, Segmented } from '@/ui';
import { BACKUP_INTERVALS } from './autoBackup';
import {
  AUTO_BACKUP_FILE,
  canBackUpAutomatically,
  chooseAutoBackupFile,
  runAutoBackup,
  setAutoBackupInterval,
  stopAutoBackup,
  useAutoBackupState,
} from './autoBackupRunner';
import { backupErrorKey } from './backupErrors';
import { exportBackup } from './backupFiles';

type Message = { text: string; isError: boolean };

/** Row of "Your data" and its sheet: choose the file, how often, see whether it works. */
export function AutoBackupSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { language } = useLanguage();
  const db = useDb();
  const { state, running } = useAutoBackupState();
  useGuideFact('automatic', state !== null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  if (!canBackUpAutomatically()) return null;

  const working = busy || running;
  const formatDate = (ms: number) =>
    new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(ms),
    );
  const muted = { color: theme.colors.onSurfaceVariant };

  const guarded = async (work: () => Promise<Message | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await work());
    } catch (error) {
      setMessage({ text: t(`settings.backup.errors.${backupErrorKey(error)}`), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const backUpNow = async (allowShrink = false): Promise<Message | null> => {
    const result = await runAutoBackup(db, { force: true, allowShrink });
    // Problems are shown from the stored state, so they are still there tomorrow.
    return result === 'saved' ? { text: t('settings.autoBackup.works'), isError: false } : null;
  };

  const status = !state
    ? t('settings.autoBackup.offHint')
    : state.problem
      ? t(`settings.autoBackup.problems.${state.problem}.short`)
      : state.savedAt
        ? t('settings.autoBackup.savedAt', { date: formatDate(state.savedAt) })
        : t('settings.autoBackup.notYet');

  const choose = () =>
    void guarded(async () => ((await chooseAutoBackupFile()) ? backUpNow() : null));

  return (
    <>
      <ListRow
        divider
        icon={state?.problem ? 'cloud-alert' : 'cloud-sync-outline'}
        title={t('settings.autoBackup.title')}
        description={status}
        value={state ? t(`settings.autoBackup.every.${state.every}`) : t('settings.autoBackup.off')}
        onPress={() => {
          setMessage(null);
          setOpen(true);
        }}
        testID="auto-backup"
      />
      <BottomSheet
        visible={open}
        onDismiss={() => setOpen(false)}
        title={t('settings.autoBackup.title')}
        testID="auto-backup-sheet"
      >
        <View style={styles.sheet}>
          {state ? (
            <>
              <Text variant="bodyMedium" testID="auto-backup-status">
                {status}
              </Text>
              {state.problem ? (
                <HelperText type="error" style={styles.flush} testID="auto-backup-problem">
                  {t(`settings.autoBackup.problems.${state.problem}.help`, {
                    count: state.recipes,
                  })}
                </HelperText>
              ) : null}
              <Segmented
                value={state.every}
                options={BACKUP_INTERVALS.map((every) => ({
                  value: every,
                  label: t(`settings.autoBackup.every.${every}`),
                  testID: `auto-backup-${every}`,
                }))}
                onChange={(every) => void setAutoBackupInterval(every)}
              />
              <Text variant="bodySmall" style={muted}>
                {t('settings.autoBackup.when')}
              </Text>
              {state.problem === 'shrunk' ? (
                <Button
                  mode="contained"
                  disabled={working}
                  onPress={() => setReplacing(true)}
                  testID="auto-backup-replace"
                >
                  {t('settings.autoBackup.replace')}
                </Button>
              ) : (
                <Button
                  mode="contained"
                  icon="cloud-upload-outline"
                  disabled={working}
                  onPress={() => void guarded(() => backUpNow())}
                  testID="auto-backup-now"
                >
                  {t('settings.autoBackup.now')}
                </Button>
              )}
              <Button
                mode="outlined"
                disabled={working}
                onPress={choose}
                testID="auto-backup-choose"
              >
                {t('settings.autoBackup.chooseOther')}
              </Button>
              <Button
                disabled={working}
                onPress={() => {
                  setMessage(null);
                  void stopAutoBackup();
                }}
                testID="auto-backup-stop"
              >
                {t('settings.autoBackup.stop')}
              </Button>
            </>
          ) : (
            <>
              <Text variant="bodyMedium">{t('settings.autoBackup.intro')}</Text>
              <Text variant="titleSmall">{t('settings.autoBackup.step1')}</Text>
              <Text variant="bodySmall" style={muted}>
                {t('settings.autoBackup.step1Body')}
              </Text>
              <Button
                mode="outlined"
                icon="file-plus-outline"
                disabled={working}
                onPress={() =>
                  void guarded(async () => {
                    await exportBackup(db, AUTO_BACKUP_FILE);
                    return null;
                  })
                }
                testID="auto-backup-create"
              >
                {t('settings.autoBackup.create')}
              </Button>
              <Text variant="titleSmall">{t('settings.autoBackup.step2')}</Text>
              <Text variant="bodySmall" style={muted}>
                {t('settings.autoBackup.step2Body', { file: AUTO_BACKUP_FILE })}
              </Text>
              <Button
                mode="contained"
                icon="file-check-outline"
                disabled={working}
                onPress={choose}
                testID="auto-backup-choose"
              >
                {t('settings.autoBackup.choose')}
              </Button>
              <Text variant="bodySmall" style={muted}>
                {t('settings.autoBackup.privacy')}
              </Text>
            </>
          )}
          {working ? <ActivityIndicator size="small" testID="auto-backup-busy" /> : null}
          {message ? (
            <HelperText
              type={message.isError ? 'error' : 'info'}
              style={styles.flush}
              testID="auto-backup-message"
            >
              {message.text}
            </HelperText>
          ) : null}
        </View>
      </BottomSheet>
      <ConfirmDialog
        visible={replacing}
        title={t('settings.autoBackup.replaceTitle')}
        body={t('settings.autoBackup.replaceBody', { count: state?.recipes ?? 0 })}
        cancelLabel={t('settings.backup.cancel')}
        confirmLabel={t('settings.autoBackup.replace')}
        onCancel={() => setReplacing(false)}
        onConfirm={() => {
          setReplacing(false);
          void guarded(() => backUpNow(true));
        }}
        destructive
        confirmTestID="auto-backup-confirm-replace"
      />
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 12, paddingHorizontal: spacing.md },
  flush: { paddingHorizontal: 0 },
});
