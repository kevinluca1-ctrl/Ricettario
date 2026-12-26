import { router } from 'expo-router';
import { useState } from 'react';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { listBatch, startReading } from '@/db/repositories/batch';
import { MAX_RECIPES, stateOf } from '@/features/batch/batch';
import { BatchList } from '@/features/batch/components/BatchList';
import { CollectStep } from '@/features/batch/components/CollectStep';
import { EmptyState } from '@/ui';

/**
 * Several recipes at once (docs/adr/0041): collect the pages or links of up to ten, let the app
 * read them, then check and save one after the other. All of it is kept as drafts.
 */
export default function BatchScreen() {
  const { t } = useTranslation('recipes');
  const mutate = useDbMutation();
  const rows = useDbQuery(listBatch);
  const collected = rows.filter((row) => stateOf(row, null) === 'collecting');
  const others = rows.filter((row) => !collected.includes(row));
  const [view, setView] = useState<'collect' | 'list'>(() =>
    collected.length > 0 || others.length === 0 ? 'collect' : 'list',
  );
  const collect = () => setView('collect');

  if (view === 'list' && others.length > 0) {
    return (
      <BatchList
        rows={others}
        onCollect={collected.length > 0 || others.length < MAX_RECIPES ? collect : null}
      />
    );
  }
  if (view === 'list' && collected.length === 0) {
    return (
      <EmptyState
        icon="check-all"
        title={t('batch.done.title')}
        body={t('batch.done.body')}
        testID="batch-done"
      >
        <Button mode="contained" onPress={() => router.replace('/')} testID="batch-to-recipes">
          {t('batch.done.open')}
        </Button>
        <Button onPress={collect} testID="batch-more">
          {t('batch.more')}
        </Button>
      </EmptyState>
    );
  }
  return (
    <CollectStep
      rows={collected}
      room={MAX_RECIPES - others.length}
      others={others.length}
      onRead={() => {
        mutate(startReading);
        setView('list');
      }}
      onShowOthers={() => setView('list')}
    />
  );
}
