import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  IconButton,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useAiPaused } from '@/features/guide/store';
import { illustrateWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Illustration } from '@/features/import/ai/illustrate';
import { CALL_COST } from '@/features/import/ai/quota';
import { aiAttribution } from '@/features/photos/illustrations';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { importPhotoFromBase64, resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { isWide, rowWidth } from '@/lib/photoSize';
import { tidyText } from '@/lib/tidyText';
import { palette, radius, spacing } from '@/theme';
import type { StepPhotoInput } from '../../schema';
import { ReorderSheet } from '../ReorderSheet';

/** Whether an AI image is being made, or waits for "Keep" or "Discard". */
export type AiImageState = 'none' | 'busy' | 'undecided';

/** What the function accepts (illustrateRequestSchema). */
const MAX_TITLE = 120;
const MAX_STEP = 600;
const MIN_STEP = 3;

type Props = {
  /** Title of the recipe and text of the step: what an AI image is made from. */
  title: string;
  stepText: string;
  photos: StepPhotoInput[];
  onChange: (photos: StepPhotoInput[]) => void;
  /** Files stored by this field; the form deletes them again if they are never saved. */
  onStored: (paths: string[]) => void;
  onImageState: (state: AiImageState) => void;
};

/**
 * Photos of one step, for cooking mode: thumbnails, their order, and camera, gallery and AI as
 * sources. An AI image is a draft until "Keep" and stays labelled (ADR-0011).
 */
export function StepPhotosField({
  title,
  stepText,
  photos,
  onChange,
  onStored,
  onImageState,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { email } = useAccount();
  const aiPaused = useAiPaused();
  const [viewing, setViewing] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Illustration | null>(null);
  const [aiError, setAiError] = useState<AiError | null>(null);
  const [keepFailed, setKeepFailed] = useState(false);
  const add = (stored: StoredPhoto[], attribution?: StepPhotoInput['attribution']) => {
    onStored(stored.map((photo) => photo.path));
    onChange([
      ...photos,
      ...stored.map((photo) => ({
        path: photo.path,
        thumbPath: photo.thumbPath,
        width: photo.width,
        height: photo.height,
        ...(attribution ? { attribution } : {}),
      })),
    ]);
  };
  const { fromCamera, fromGallery, importing, error } = usePhotoPicker((stored) => add(stored));

  const muted = { color: theme.colors.onSurfaceVariant };
  const step = tidyText(stepText).slice(0, MAX_STEP);

  const draw = async () => {
    setKeepFailed(false);
    if (email === null) {
      setAiError('ai_sign_in');
      return;
    }
    setAiError(null);
    setDrawing(true);
    onImageState('busy');
    // A new recipe may not have a title yet: the step then has to say it all.
    const dish = (tidyText(title) || step).slice(0, MAX_TITLE);
    const result = await illustrateWithAi({ title: dish, step });
    setDrawing(false);
    if (result.ok) setDraft(result.data);
    else setAiError(result.error);
    onImageState(result.ok ? 'undecided' : 'none');
  };
  const discard = () => {
    setDraft(null);
    setKeepFailed(false);
    onImageState('none');
  };
  const keep = async (illustration: Illustration) => {
    try {
      const stored = await importPhotoFromBase64(illustration.image.data);
      add([stored], aiAttribution(illustration));
      discard();
    } catch {
      setKeepFailed(true);
    }
  };

  const thumb = (photo: StepPhotoInput) => (
    <View>
      <Image
        source={{ uri: resolvePhotoUri(photo.thumbPath ?? photo.path) }}
        style={[styles.thumb, isWide(photo) && { width: rowWidth(photo, THUMB) }]}
        contentFit="cover"
      />
      {photo.attribution?.source === 'ai_illustration' ? (
        <Text variant="labelSmall" style={styles.badge} accessibilityLabel={t('illustrate.label')}>
          {t('form.stepDialog.aiBadge')}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={styles.field}>
      <View style={styles.head}>
        <Text variant="labelLarge" style={styles.flex}>
          {t('form.stepDialog.photos')}
        </Text>
        {photos.length > 1 ? (
          <Button
            compact
            icon="swap-vertical"
            onPress={() => setReordering(true)}
            testID="step-photo-reorder"
          >
            {t('form.reorder')}
          </Button>
        ) : null}
      </View>
      <Text variant="bodySmall" style={muted}>
        {t('form.stepDialog.photosHint')}
      </Text>
      {photos.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.strip}>
            {photos.map((photo, index) => (
              <View key={photo.id ?? photo.path}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setViewing(index)}
                  accessibilityLabel={t('photos.open', { index: index + 1 })}
                  testID={`step-photo-${index}`}
                >
                  {thumb(photo)}
                </Pressable>
                <IconButton
                  icon="close"
                  size={14}
                  mode="contained"
                  style={styles.remove}
                  accessibilityLabel={t('form.stepDialog.removePhoto', { index: index + 1 })}
                  onPress={() => onChange(photos.filter((_, i) => i !== index))}
                  testID={`step-photo-remove-${index}`}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
      {importing > 0 ? (
        <View style={styles.importing}>
          <ActivityIndicator size="small" />
          <Text variant="bodySmall">{t('photos.importing', { count: importing })}</Text>
        </View>
      ) : (
        <View style={styles.buttons}>
          <GuideTarget at="recipe.stepPhoto" shape="pill" style={styles.buttons}>
            <Button
              mode="outlined"
              compact
              icon="camera-outline"
              onPress={() => void fromCamera()}
              testID="step-photo-camera"
            >
              {t('form.stepDialog.camera')}
            </Button>
            <Button
              mode="outlined"
              compact
              icon="image-multiple-outline"
              onPress={() => void fromGallery()}
              testID="step-photo-gallery"
            >
              {t('form.stepDialog.gallery')}
            </Button>
          </GuideTarget>
          {aiPaused ? null : (
            <Button
              mode="outlined"
              compact
              icon="creation-outline"
              loading={drawing}
              disabled={drawing || draft !== null || step.length < MIN_STEP}
              onPress={() => void draw()}
              testID="step-photo-ai"
            >
              {drawing ? t('form.stepDialog.aiWorking') : t('form.stepDialog.ai')}
            </Button>
          )}
        </View>
      )}
      {drawing ? (
        <Text variant="bodySmall" style={muted}>
          {t('illustrate.costNote', { cost: CALL_COST.illustrate })}
        </Text>
      ) : null}
      {draft ? (
        <View style={styles.draft} testID="step-photo-ai-draft">
          <Image
            source={{ uri: `data:${draft.image.mediaType};base64,${draft.image.data}` }}
            style={styles.draftImage}
            contentFit="cover"
            accessibilityLabel={t('illustrate.label')}
          />
          <Text variant="labelSmall" style={muted}>
            {t('illustrate.label')}
          </Text>
          <View style={styles.buttons}>
            <Button mode="contained" onPress={() => void keep(draft)} testID="step-photo-ai-keep">
              {t('illustrate.keep')}
            </Button>
            <Button onPress={discard} testID="step-photo-ai-discard">
              {t('illustrate.discard')}
            </Button>
          </View>
        </View>
      ) : null}
      {error ? <HelperText type="error">{t(`photos.${error}`)}</HelperText> : null}
      {aiError ? (
        <HelperText type="error" testID="step-photo-ai-error">
          {t(`import.errors.${aiError}`)}
        </HelperText>
      ) : null}
      {keepFailed ? <HelperText type="error">{t('illustrate.saveFailed')}</HelperText> : null}
      <PhotoViewer
        photos={photos.map((photo) => ({
          key: photo.id ?? photo.path,
          uri: resolvePhotoUri(photo.path),
          wide: isWide(photo),
        }))}
        index={viewing}
        onClose={() => setViewing(null)}
      />
      {reordering ? (
        <ReorderSheet
          title={t('photos.reorder')}
          items={photos}
          keyOf={(photo) => photo.id ?? photo.path}
          renderLabel={(photo, index) => (
            <View style={styles.reorderRow}>
              {thumb(photo)}
              <Text variant="bodyLarge">{t('photos.item', { index: index + 1 })}</Text>
            </View>
          )}
          onCancel={() => setReordering(false)}
          onDone={(next) => {
            onChange(next);
            setReordering(false);
          }}
        />
      ) : null}
    </View>
  );
}

const THUMB = 72;

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  strip: { flexDirection: 'row', gap: spacing.sm },
  thumb: { width: THUMB, height: THUMB, maxWidth: 220, borderRadius: radius.sm },
  badge: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    overflow: 'hidden',
    color: palette.white,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  remove: { position: 'absolute', top: spacing.xs, right: spacing.xs, margin: 0 },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  importing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  draft: { gap: spacing.xs, marginTop: spacing.sm },
  draftImage: { width: '100%', aspectRatio: 1, borderRadius: radius.md },
  reorderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
