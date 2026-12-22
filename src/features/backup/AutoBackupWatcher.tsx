import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Portal, Snackbar } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { canBackUpAutomatically, runAutoBackup } from './autoBackupRunner';

/** Leaves the start of the app to the screens; a backup reads every photo. */
const START_DELAY_MS = 8000;

/** Runs the automatic backup when it is due: after the start and on every return to the app. */
export function AutoBackupWatcher() {
  const { t } = useTranslation();
  const db = useDb();
  const [failed, setFailed] = useState(false);
  const told = useRef(false);

  useEffect(() => {
    if (!canBackUpAutomatically()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const plan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void runAutoBackup(db).then((result) => {
          if (!active || told.current) return;
          if (result !== 'unreachable' && result !== 'shrunk') return;
          // A backup that silently stopped is worse than none; once per start is enough.
          told.current = true;
          setFailed(true);
        });
      }, START_DELAY_MS);
    };
    plan();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') plan();
      else clearTimeout(timer);
    });
    return () => {
      active = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [db]);

  return (
    <Portal>
      <Snackbar
        visible={failed}
        onDismiss={() => setFailed(false)}
        duration={10000}
        action={{
          label: t('settings.autoBackup.look'),
          onPress: () => router.push('/settings/data'),
        }}
      >
        {t('settings.autoBackup.failedNotice')}
      </Snackbar>
    </Portal>
  );
}
