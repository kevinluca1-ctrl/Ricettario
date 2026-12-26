import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import { keepCollected } from '@/db/repositories/batch';
import { newId } from '@/lib/id';
import { spacing } from '@/theme';
import { Card, ListRow, StableTextInput } from '@/ui';

import { collectedPayload, linksIn } from '../batch';

/** Several links, one below the other: each becomes a recipe. */
export function LinksCard({ room }: { room: number }) {
  const { t } = useTranslation('recipes');
  const mutate = useDbMutation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<'none' | 'left' | null>(null);

  const add = () => {
    const links = linksIn(text);
    if (links.length === 0) {
      setProblem('none');
      return;
    }
    const taken = links.slice(0, Math.max(0, room));
    const left = links.slice(taken.length);
    mutate((db) => {
      for (const link of taken) {
        keepCollected(db, { id: newId(), payload: collectedPayload({ pages: [], link }) });
      }
    });
    setText(left.join('\n'));
    setProblem(left.length > 0 ? 'left' : null);
  };

  return (
    <Card>
      <ListRow
        icon="link-variant"
        title={t('batch.links.title')}
        description={t('batch.links.hint')}
        expanded={open}
        onPress={() => setOpen(!open)}
        testID="batch-links"
      />
      {open ? (
        <View style={styles.body}>
          <StableTextInput
            label={t('batch.links.label')}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setProblem(null);
            }}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            error={problem !== null}
            testID="batch-links-text"
          />
          {problem ? (
            <HelperText type="error" padding="none" testID="batch-links-problem">
              {t(`batch.links.${problem}`)}
            </HelperText>
          ) : null}
          <Button
            mode="outlined"
            icon="plus"
            disabled={text.trim() === ''}
            onPress={add}
            testID="batch-links-add"
          >
            {t('batch.links.add')}
          </Button>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
});
