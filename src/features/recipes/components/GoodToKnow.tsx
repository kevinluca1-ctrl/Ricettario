// "Good to know" on the recipe page: one line, the text opens below it (CLAUDE.md: the card stays
// simple, what is about the dish is one tap deeper).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

export function GoodToKnow({ text }: { text: string }) {
  const { t } = useTranslation('recipes');
  const [open, setOpen] = useState(false);
  if (text.trim() === '') return null;
  return (
    <View style={styles.wrap}>
      <Card>
        <ListRow
          plain
          icon="lightbulb-on-outline"
          title={t('detail.goodToKnow')}
          description={t('detail.goodToKnowHint')}
          expanded={open}
          onPress={() => setOpen((value) => !value)}
          testID="good-to-know"
        />
        {open ? (
          <Text variant="bodyLarge" style={styles.text} testID="good-to-know-text">
            {text}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, paddingTop: spacing.lg },
  text: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
});
