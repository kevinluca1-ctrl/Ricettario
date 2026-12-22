import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { setCurrentHome } from '@/db/repositories/homes';
import { ActionSheet } from '@/ui';

import type { Places } from '../usePlaces';

const manage = () => router.push('/pantry/homes');

/** Which home the pantry shows: one, or all of them. Also the way to add homes and places. */
export function HomeSwitcher({ from, onChange }: { from: Places; onChange?: () => void }) {
  const { t } = useTranslation('pantry');
  const db = useDb();
  const [open, setOpen] = useState(false);
  const { homes, home, several, homeName } = from;
  const choose = (id: string | null) => {
    setCurrentHome(db, id);
    onChange?.();
  };
  const option = (key: string, title: string, selected: boolean, id: string | null) => ({
    key,
    icon: selected ? 'check' : id === null ? 'home-group' : 'home-outline',
    title,
    description:
      id === null
        ? undefined
        : t('homes.placeCount', {
            count: homes.find((row) => row.id === id)?.places.length ?? 0,
          }),
    onPress: () => choose(id),
    testID: `home-${key}`,
  });
  return (
    <>
      <Button
        compact
        icon="home-outline"
        style={styles.button}
        onPress={() => (several ? setOpen(true) : manage())}
        accessibilityHint={several ? t('homes.switch') : t('homes.manage')}
        testID="home-switcher"
      >
        {home ? homeName(home) : t('homes.all')}
      </Button>
      <ActionSheet
        visible={open}
        onDismiss={() => setOpen(false)}
        title={t('homes.switch')}
        groups={[
          [
            ...homes.map((row) => option(row.id, homeName(row), row.id === home?.id, row.id)),
            option('all', t('homes.all'), home === null, null),
          ],
          [
            {
              key: 'manage',
              icon: 'pencil-outline',
              title: t('homes.manage'),
              onPress: manage,
              testID: 'home-manage',
            },
          ],
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({ button: { alignSelf: 'flex-start' } });
