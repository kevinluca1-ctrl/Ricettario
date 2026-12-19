import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { AiError } from '../ai/aiClient';
import type { CoverCandidate } from '../coverPhoto';
import type { DraftRecipe } from '../draft';
import type { MappedDraft } from '../mapDraft';

type Props = {
  draft: DraftRecipe;
  unplaced: MappedDraft['unplaced'];
  /** The website's photo, when there is one; `useCover` says whether it is kept on Save. */
  cover?: CoverCandidate | null;
  useCover?: boolean;
  onUseCoverChange?: (value: boolean) => void;
  /** Offered when the recipe is not in the app's language; the AI translates the form. */
  translate?: {
    language: 'de' | 'en' | 'it';
    status: 'idle' | 'busy' | 'done';
    error: AiError | null;
    onTranslate: () => void;
  } | null;
};

/**
 * On the review screen, above the form: the recipe as the source wrote it, to compare
 * with, and the words the app had no cuisine or course for.
 */
export function ImportSourcePanel({
  draft,
  unplaced,
  cover = null,
  useCover = false,
  onUseCoverChange,
  translate = null,
}: Props) {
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
      {translate ? (
        <View style={styles.translate} testID="import-translate">
          {translate.status === 'done' ? (
            <Text variant="bodySmall" testID="import-translated">
              {t('import.review.translated')}
            </Text>
          ) : (
            <>
              <Button
                mode="outlined"
                icon="translate"
                loading={translate.status === 'busy'}
                disabled={translate.status === 'busy'}
                onPress={translate.onTranslate}
                testID="import-translate-button"
              >
                {translate.status === 'busy'
                  ? t('import.review.translating')
                  : t('import.review.translate', {
                      language: t(`import.review.languageNames.${translate.language}`),
                    })}
              </Button>
              <Text variant="bodySmall" style={muted}>
                {t('import.review.translateNote')}
              </Text>
              {translate.error ? (
                <HelperText type="error" testID="import-translate-error">
                  {t(`import.errors.${translate.error}`)}
                </HelperText>
              ) : null}
            </>
          )}
        </View>
      ) : null}
      {cover ? (
        <View style={styles.cover} testID="import-cover">
          <Image source={{ uri: cover.url }} style={styles.coverImage} accessible={false} />
          <View style={styles.coverText}>
            <Text variant="labelLarge">{t('import.review.coverTitle')}</Text>
            <Text variant="bodySmall" style={muted}>
              {t('import.review.coverCredit', { site: cover.attribution.author ?? '' })}
            </Text>
          </View>
          <Switch
            value={useCover}
            onValueChange={onUseCoverChange}
            accessibilityLabel={t('import.review.coverTitle')}
            testID="import-cover-switch"
          />
        </View>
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
  translate: { gap: spacing.xs },
  cover: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  coverImage: { width: 64, height: 64, borderRadius: radius.sm },
  coverText: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
