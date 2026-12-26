import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, IconButton, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import { readAgain } from '@/db/repositories/batch';
import type { DraftRow } from '@/db/repositories/drafts';
import { tellDrafts } from '@/features/drafts/draftEvents';
import { spacing } from '@/theme';
import { BottomBar, Card, ListRow } from '@/ui';

import { nextToCheck, stateOf, workOf, type RecipeState } from '../batch';
import type { ReadProblem } from '../reader';
import { askToRead, useReaderState } from '../status';
import { useRecipeWords } from '../words';

const ICONS: Record<RecipeState, string> = {
  collecting: 'image-multiple-outline',
  waiting: 'clock-outline',
  reading: 'clock-outline',
  questions: 'help-circle-outline',
  ready: 'check-circle-outline',
  failed: 'alert-circle-outline',
};

type Props = {
  rows: readonly DraftRow[];
  /** Not offered while there is no room for more. */
  onCollect: (() => void) | null;
};

/** The recipes that were collected: which can be checked, and what became of the others. */
export function BatchList({ rows, onCollect }: Props) {
  const { t } = useTranslation('recipes');
  const mutate = useDbMutation();
  const words = useRecipeWords();
  const { reading, paused } = useReaderState();
  const first = nextToCheck(rows, null);
  const check = (id: string) => router.push({ pathname: '/recipe/import', params: { draft: id } });

  const wordsFor = (row: DraftRow, state: RecipeState): string => {
    if (state === 'ready' || state === 'waiting') return t(`batch.state.${state}`);
    if (state === 'reading') return t('batch.state.reading', { inside: words.inside(row.payload) });
    if (state === 'questions') {
      return t('batch.state.questions', { count: workOf(row.payload).questions });
    }
    const problem = (row.batchProblem ?? 'ai_invalid') as ReadProblem;
    return problem === 'unreadable'
      ? t('import.files.errors.unreadable')
      : t(`import.errors.${problem}`, { defaultValue: t('import.errors.ai_invalid') });
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <Text variant="titleLarge">{t('batch.list.title', { count: rows.length })}</Text>
          <Text variant="bodyMedium">{t('batch.list.leave')}</Text>
        </View>
        {paused && paused !== 'offline' ? (
          <Card padded testID="batch-paused">
            <Text variant="bodyMedium" accessibilityLiveRegion="polite">
              {t(
                `batch.paused.${paused === 'ai_limit' || paused === 'ai_busy' ? paused : 'ai_offline'}`,
              )}
            </Text>
            <Button
              mode="outlined"
              icon="refresh"
              style={styles.start}
              onPress={askToRead}
              testID="batch-now"
            >
              {t('batch.now')}
            </Button>
          </Card>
        ) : null}
        <Card>
          {rows.map((row, index) => {
            const state = stateOf(row, reading);
            const name = row.title.trim() || t('batch.recipe', { number: index + 1 });
            const pressable = state === 'ready' || state === 'questions' || state === 'failed';
            return (
              <View key={row.id} testID={`batch-row-${index}`}>
                <View style={styles.row}>
                  <View style={styles.grow}>
                    <ListRow
                      divider={index > 0}
                      {...(state === 'reading'
                        ? { start: <ActivityIndicator size={24} /> }
                        : { icon: ICONS[state] })}
                      title={name}
                      description={wordsFor(row, state)}
                      onPress={pressable ? () => check(row.id) : undefined}
                      testID={`batch-check-${index}`}
                    />
                  </View>
                  <IconButton
                    icon="close"
                    size={20}
                    style={styles.remove}
                    accessibilityLabel={t('batch.remove', { name })}
                    onPress={() => tellDrafts({ type: 'discard', id: row.id })}
                    testID={`batch-remove-${index}`}
                  />
                </View>
                {state === 'failed' ? (
                  <Button
                    icon="refresh"
                    style={styles.again}
                    onPress={() => mutate((db) => readAgain(db, row.id))}
                    testID={`batch-again-${index}`}
                  >
                    {t('batch.again')}
                  </Button>
                ) : null}
              </View>
            );
          })}
        </Card>
        {onCollect ? (
          <Button icon="plus" style={styles.start} onPress={onCollect} testID="batch-more">
            {t('batch.more')}
          </Button>
        ) : null}
      </ScrollView>
      {first ? (
        <BottomBar>
          <Button
            mode="contained"
            style={styles.grow}
            onPress={() => check(first)}
            testID="batch-check"
          >
            {t('batch.check')}
          </Button>
        </BottomBar>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  intro: { gap: spacing.xs },
  start: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  remove: { margin: 0, width: 48, height: 48 },
  again: { alignSelf: 'flex-start', marginLeft: 48, marginBottom: spacing.sm },
});
