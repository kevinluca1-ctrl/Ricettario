import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { startChapter } from '@/features/guide/store';
import { PhotoCover } from '@/features/welcome/PhotoCover';
import { SETTING_KEYS, writeSetting } from '@/lib/storage';

/** The first thing a new user sees. */
export default function WelcomeScreen() {
  const { t } = useTranslation('welcome');

  // However it is left (a button, the back gesture), it does not come back by itself.
  useEffect(
    () => () => {
      void writeSetting(SETTING_KEYS.welcomeSeen, 'true');
    },
    [],
  );

  return (
    <PhotoCover
      title={t('title')}
      body={t('body')}
      main={{
        label: t('startTour'),
        onPress: () => {
          router.back();
          startChapter('recipe');
        },
        testID: 'welcome-guide',
      }}
      skip={{ label: t('skip'), onPress: () => router.back(), testID: 'welcome-skip' }}
      testID="welcome"
    />
  );
}
