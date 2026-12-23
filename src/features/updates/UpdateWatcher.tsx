import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';
import { Message } from '@/ui';

import { isCheckDue } from './release';
import { checkForUpdate, loadKnownUpdate, startCounting } from './updates';

/** After the screens, and not at the same moment as the automatic backup. */
const START_DELAY_MS = 5000;

type Props = {
  /** Other systems do not install from GitHub, and a development build is never "old". */
  active?: boolean;
};

/** Asks GitHub at most once a day for a newer version and says so once per version. */
export function UpdateWatcher({ active = Platform.OS === 'android' && !__DEV__ }: Props) {
  const { t } = useTranslation();
  const { updateCheck } = usePreferences();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let mounted = true;
    const look = async () => {
      const checkedAt = await loadKnownUpdate();
      if (!updateCheck || !mounted) return;
      const now = Date.now();
      if (checkedAt === null) return startCounting(now);
      if (!isCheckDue(checkedAt, now)) return;
      const release = await checkForUpdate(now);
      if (!release || !mounted) return;
      if ((await readSetting(SETTING_KEYS.updateTold)) === release.version) return;
      void writeSetting(SETTING_KEYS.updateTold, release.version);
      setVersion(release.version);
    };
    const plan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void look(), START_DELAY_MS);
    };
    plan();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') plan();
      else clearTimeout(timer);
    });
    return () => {
      mounted = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [active, updateCheck]);

  return (
    <Portal>
      <Message
        text={version && t('update.available', { version })}
        onDismiss={() => setVersion(null)}
        action={{
          label: t('update.look'),
          onPress: () => router.push('/settings/about'),
          testID: 'update-look',
        }}
        testID="update-message"
      />
    </Portal>
  );
}
