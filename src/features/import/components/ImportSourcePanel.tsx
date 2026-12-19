import { Image as PageImage } from 'expo-image';
import { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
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
  /** Photos the page shows on its steps; `useStepPhotos` says whether they are kept on Save. */
  stepPhotos?: number;
  useStepPhotos?: boolean;
  onUseStepPhotosChange?: (value: boolean) => void;
  /** Scans the draft was read from; `onOpenScan` shows one in full next to the draft. */
  scans?: readonly StoredPhoto[];
  keepScans?: boolean;
  onKeepScansChange?: (value: boolean) => void;
  onOpenScan?: (index: number) => void;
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
  stepPhotos = 0,
  useStepPhotos = false,
  onUseStepPhotosChange,
  scans = [],
  keepScans = true,
  onKeepScansChange,
  onOpenScan,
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
      {scans.length > 0 ? (
        <View style={styles.scans} testID="import-scans">
          <ScrollView horizontal contentContainerStyle={styles.scanStrip}>
            {scans.map((scan, index) => (
              <Pressable
                key={scan.path}
                onPress={() => onOpenScan?.(index)}
                accessibilityRole="imagebutton"
                accessibilityLabel={t('import.files.openPage', { index: index + 1 })}
                testID={`import-scan-${index}`}
              >
                <PageImage
                  source={{ uri: resolvePhotoUri(scan.thumbPath ?? scan.path) }}
                  style={styles.scanThumb}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </ScrollView>
          <Text variant="bodySmall" style={muted}>
            {t('import.review.scansHint')}
          </Text>
          <View style={styles.cover}>
            <Text variant="labelLarge" style={styles.coverText}>
              {t('import.review.keepScans')}
            </Text>
            <Switch
              value={keepScans}
              onValueChange={onKeepScansChange}
              accessibilityLabel={t('import.review.keepScans')}
              testID="import-keep-scans"
            />
          </View>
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
      {stepPhotos > 0 ? (
        <View style={styles.cover} testID="import-step-photos">
          <View style={styles.coverText}>
            <Text variant="labelLarge">
              {t('import.review.stepPhotosTitle', { count: stepPhotos })}
            </Text>
            <Text variant="bodySmall" style={muted}>
              {t('import.review.stepPhotosNote')}
            </Text>
          </View>
          <Switch
            value={useStepPhotos}
            onValueChange={onUseStepPhotosChange}
            accessibilityLabel={t('import.review.stepPhotosTitle', { count: stepPhotos })}
            testID="import-step-photos-switch"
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
  scans: { gap: spacing.sm },
  scanStrip: { gap: spacing.sm },
  scanThumb: { width: 84, height: 112, borderRadius: radius.sm },
  cover: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  coverImage: { width: 64, height: 64, borderRadius: radius.sm },
  coverText: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
