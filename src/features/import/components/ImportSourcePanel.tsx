import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { DraftRecipe } from '../draft';
import type { MappedDraft } from '../mapDraft';

type Props = { draft: DraftRecipe; unplaced: MappedDraft['unplaced'] };

/**
 * On the review screen, above the form: the recipe as the source wrote it, to compare
 * with, and the words the app had no cuisine or course for.
 */
export function ImportSourcePanel({ draft, unplaced }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { url } = draft.source;
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <Surface elevation={1} style={styles.panel} testID="import-source">
      <Text variant="titleSmall">{t('import.review.title')}</Text>
      <Text variant="bodySmall" style={muted}>
        {t('import.review.body')}
      </Text>
      {unplaced.cuisine ? (
        <Text variant="bodySmall" testID="import-unplaced-cuisine">
          {t('import.review.cuisine', { value: unplaced.cuisine })}
        </Text>
      ) : null}
      {unplaced.course ? (
        <Text variant="bodySmall" testID="import-unplaced-course">
          {t('import.review.course', { value: unplaced.course })}
        </Text>
      ) : null}
      {open ? (
        <View style={styles.original} testID="import-original">
          {draft.description ? (
            <>
              <Text variant="labelLarge">{t('form.fields.description')}</Text>
              <Text variant="bodySmall" selectable>
                {draft.description}
              </Text>
            </>
          ) : null}
          {draft.ingredients.length > 0 ? (
            <Text variant="labelLarge">{t('form.sections.ingredients')}</Text>
          ) : null}
          {draft.ingredients.map((row, index) => (
            <Text key={`i${index}`} variant="bodySmall" selectable>
              {row.rawText}
            </Text>
          ))}
          {draft.steps.length > 0 ? (
            <Text variant="labelLarge">{t('form.sections.steps')}</Text>
          ) : null}
          {draft.steps.map((step, index) => (
            <Text key={`s${index}`} variant="bodySmall" selectable>
              {step.text}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          icon={open ? 'chevron-up' : 'chevron-down'}
          onPress={() => setOpen(!open)}
          testID="import-toggle-original"
        >
          {t(open ? 'import.review.hide' : 'import.review.show')}
        </Button>
        {url ? (
          <Button icon="open-in-new" onPress={() => void Linking.openURL(url)}>
            {t('import.review.openPage')}
          </Button>
        ) : null}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.md },
  original: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
