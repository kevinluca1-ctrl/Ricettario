import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Icon,
  IconButton,
  Portal,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import {
  addRecipePhotos,
  photoCrop,
  reorderRecipePhotos,
  setCoverPhoto,
  setPhotoCrop,
} from '@/db/repositories/photos';
import type { PhotoRow } from '@/db/repositories/recipes';
import { photoCredit } from '@/features/photos/credit';
import { COVER_ASPECT } from '@/features/photos/crop';
import { CropEditor } from '@/features/photos/CropEditor';
import { CroppedImage } from '@/features/photos/CroppedImage';
import { SuggestedPhotoCard } from '@/features/suggestions/components/SuggestedPhotoCard';
import { WebPhotoDialog } from '@/features/photos/WebPhotoDialog';
import type { WebPhoto } from '@/features/photos/webPhotos';
import { ReorderSheet } from './ReorderSheet';
import { downloadCoverPhoto } from '@/features/import/coverPhotoClient';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useCommonsSuggestion } from '@/features/suggestions/online/useCommonsSuggestion';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { palette, radius, spacing } from '@/theme';
import { ActionSheet, SelectionBar, useSelection } from '@/ui';
import { requestTrash } from '@/features/trash/requestTrash';
import { usePhotoImport } from '../usePhotoImport';

type Props = {
  recipeId: string;
  photos: PhotoRow[];
  coverPhotoId: string | null;
  /** Wikidata item of the dish: a recipe without photos may get a Commons suggestion. */
  wikidataId?: string | null;
  /** Space the see-through header needs above content that is not a photo. */
  topInset?: number;
  /** Recipe title: the search text of "Browse web" (hidden when empty). */
  title?: string;
};

/**
 * Cover image plus a strip of all photos. Photos are saved right away, so this
 * works the same for new and existing recipes.
 */
export function RecipePhotos({
  recipeId,
  photos,
  coverPhotoId,
  wikidataId = null,
  title = '',
  topInset = 0,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const mutate = useDbMutation();
  // Photo to crop: set right after adding photos or choosing a new cover.
  const [croppingId, setCroppingId] = useState<string | null>(null);
  const onAdded = (ids: string[]) => setCroppingId(ids[0] ?? null);
  const { fromCamera, fromGallery, importing, error, clearError } = usePhotoImport(
    recipeId,
    onAdded,
  );
  const cropping = photos.find((photo) => photo.id === croppingId) ?? null;
  const suggestion = useCommonsSuggestion({
    id: recipeId,
    wikidataId,
    hasPhotos: photos.length > 0,
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const { onlineSuggestions } = usePreferences();
  const [webOpen, setWebOpen] = useState(false);
  const canBrowse = onlineSuggestions && title.trim().length >= 2;
  const addWebPhoto = async (photo: WebPhoto) => {
    const stored = await downloadCoverPhoto(photo.downloadUrl, photo.attribution);
    const ids = mutate((db) => addRecipePhotos(db, recipeId, [stored]));
    setWebOpen(false);
    onAdded(ids);
  };
  const [viewing, setViewing] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  const cover = photos.find((photo) => photo.id === coverPhotoId) ?? null;
  // The cover is always first; older recipes may still have it further back.
  const ordered = cover ? [cover, ...photos.filter((photo) => photo.id !== cover.id)] : photos;
  const openMenu = () => setMenuOpen(true);
  const listed = useMemo(() => photos.map((photo) => photo.id), [photos]);
  const selection = useSelection(listed);
  const binPhotos = (ids: readonly string[]) =>
    requestTrash({ kind: 'photo', ids, note: t('photos.deleteBody'), onDone: selection.clear });

  return (
    <View>
      <ActionSheet
        visible={menuOpen}
        onDismiss={() => setMenuOpen(false)}
        title={t('photos.add')}
        groups={[
          [
            {
              key: 'camera',
              icon: 'camera-outline',
              title: t('photos.camera'),
              onPress: () => void fromCamera(),
            },
            {
              key: 'gallery',
              icon: 'image-multiple-outline',
              title: t('photos.gallery'),
              onPress: () => void fromGallery(),
            },
            ...(canBrowse
              ? [
                  {
                    key: 'web',
                    icon: 'web',
                    title: t('photos.web.menu'),
                    onPress: () => setWebOpen(true),
                    testID: 'browse-web-photos',
                  },
                ]
              : []),
          ],
        ]}
      />
      {suggestion.photo ? <View style={{ height: topInset }} /> : null}
      {suggestion.photo ? (
        <SuggestedPhotoCard
          photo={suggestion.photo}
          busy={suggestion.busy}
          failed={suggestion.failed}
          onUse={() => void suggestion.accept(setCroppingId)}
          onDismiss={suggestion.dismiss}
        />
      ) : null}
      {cover ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setViewing(0)}
          accessibilityLabel={t('photos.open', { index: 1 })}
        >
          <CroppedImage
            uri={resolvePhotoUri(cover.uriLocal)}
            size={cover}
            crop={photoCrop(cover)}
            aspect={COVER_ASPECT}
          />
          {photos.length === 1 ? (
            <Pressable
              onPress={openMenu}
              hitSlop={8}
              style={styles.addOnCover}
              accessibilityRole="button"
              accessibilityLabel={t('photos.add')}
              testID="add-photo"
            >
              <Icon source="camera-plus-outline" size={20} color={palette.white} />
            </Pressable>
          ) : null}
        </Pressable>
      ) : (
        <Pressable
          onPress={openMenu}
          style={[
            styles.placeholder,
            { backgroundColor: theme.colors.surfaceVariant },
            !suggestion.photo && { paddingTop: topInset, height: 120 + topInset },
          ]}
          accessibilityRole="button"
          testID="add-first-photo"
        >
          <Icon source="camera-plus-outline" size={32} color={theme.colors.onSurfaceVariant} />
          <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('photos.addFirst')}
          </Text>
        </Pressable>
      )}

      {photos.length > 1 || (photos.length === 1 && !cover) ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
        >
          {ordered.map((photo, index) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              {...selection.row(photo.id, () => setViewing(index))}
              accessibilityState={selection.active ? { selected: selection.has(photo.id) } : {}}
              accessibilityLabel={t('photos.open', { index: index + 1 })}
              testID={`photo-thumb-${index}`}
            >
              <Image
                source={{ uri: resolvePhotoUri(photo.uriLocal) }}
                style={[
                  styles.thumb,
                  photo.id === coverPhotoId && {
                    borderColor: theme.colors.primary,
                    borderWidth: 2,
                  },
                ]}
                contentFit="cover"
              />
              {selection.has(photo.id) ? (
                <View style={[styles.thumb, styles.marked]}>
                  <Icon source="check-circle" size={28} color={palette.white} />
                </View>
              ) : null}
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={openMenu}
            style={[styles.thumb, styles.addTile, { borderColor: theme.colors.outline }]}
            accessibilityLabel={t('photos.add')}
            testID="add-photo"
          >
            <Icon source="plus" size={24} color={theme.colors.onSurfaceVariant} />
          </Pressable>
          {ordered.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setReordering(true)}
              style={[styles.thumb, styles.addTile, { borderColor: theme.colors.outline }]}
              accessibilityLabel={t('photos.reorder')}
              testID="reorder-photos"
            >
              <Icon source="swap-horizontal" size={24} color={theme.colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      <SelectionBar
        selection={selection}
        actions={[
          {
            key: 'delete',
            icon: 'delete-outline',
            title: t('photos.delete'),
            destructive: true,
            onPress: () => binPhotos(selection.ids),
            testID: 'selection-delete',
          },
        ]}
      />

      {importing > 0 ? (
        <View style={styles.importing}>
          <ActivityIndicator size="small" />
          <Text variant="bodySmall">{t('photos.importing', { count: importing })}</Text>
        </View>
      ) : null}

      <PhotoViewer
        photos={ordered.map((photo) => ({ key: photo.id, uri: resolvePhotoUri(photo.uriLocal) }))}
        index={viewing}
        onClose={() => setViewing(null)}
        renderFooter={(index) => {
          const shown = ordered[index];
          return shown ? <PhotoCreditLine photo={shown} /> : null;
        }}
        renderActions={(index) => {
          const shown = ordered[index];
          if (!shown) return null;
          return (
            <>
              {shown.id !== coverPhotoId ? (
                <Button
                  textColor={palette.white}
                  icon="image-check-outline"
                  onPress={() => {
                    mutate((db) => setCoverPhoto(db, recipeId, shown.id));
                    setViewing(null);
                    setCroppingId(shown.id);
                  }}
                >
                  {t('photos.setCover')}
                </Button>
              ) : (
                <Text style={styles.viewerLabel}>{t('photos.isCover')}</Text>
              )}
              <IconButton
                icon="crop"
                iconColor={palette.white}
                accessibilityLabel={t('photos.crop.adjust')}
                onPress={() => {
                  setCroppingId(shown.id);
                  setViewing(null);
                }}
                testID="photo-adjust"
              />
              <IconButton
                icon="delete-outline"
                iconColor={palette.white}
                accessibilityLabel={t('photos.delete')}
                onPress={() => {
                  setViewing(null);
                  binPhotos([shown.id]);
                }}
              />
            </>
          );
        }}
      />

      {reordering ? (
        <ReorderSheet
          title={`${t('photos.reorder')}: ${t('photos.reorderHint')}`}
          items={ordered}
          keyOf={(photo) => photo.id}
          renderLabel={(photo, index) => (
            <View style={styles.reorderRow}>
              <Image
                source={{ uri: resolvePhotoUri(photo.thumbUri ?? photo.uriLocal) }}
                style={styles.thumb}
                contentFit="cover"
              />
              <Text variant="bodyLarge">
                {index === 0 ? t('photos.isCover') : t('photos.item', { index: index + 1 })}
              </Text>
            </View>
          )}
          onCancel={() => setReordering(false)}
          onDone={(next) => {
            mutate((db) =>
              reorderRecipePhotos(
                db,
                recipeId,
                next.map((photo) => photo.id),
              ),
            );
            setReordering(false);
          }}
        />
      ) : null}

      {cropping && cropping.width && cropping.height ? (
        <CropEditor
          uri={resolvePhotoUri(cropping.uriLocal)}
          image={{ width: cropping.width, height: cropping.height }}
          initialCrop={photoCrop(cropping)}
          onCancel={() => setCroppingId(null)}
          onSave={(crop) => {
            const id = cropping.id;
            mutate((db) => setPhotoCrop(db, id, crop));
            setCroppingId(null);
          }}
        />
      ) : null}

      <WebPhotoDialog
        visible={webOpen}
        title={title}
        onChoose={addWebPhoto}
        onDismiss={() => setWebOpen(false)}
      />
      <Portal>
        <Snackbar visible={error !== null} onDismiss={clearError} duration={5000}>
          {error ? t(`photos.${error}`) : ''}
        </Snackbar>
      </Portal>
    </View>
  );
}

/** Author, license and source of a photo that is not the user's own; opens the source. */
function PhotoCreditLine({ photo }: { photo: PhotoRow }) {
  const { t } = useTranslation('recipes');
  const credit = photoCredit(photo);
  if (!credit) return null;
  const source = t(`photos.credit.source.${credit.source}`);
  const text = credit.credit ? t('photos.credit.line', { credit: credit.credit, source }) : source;
  const url = photo.sourceUrl;
  return (
    <Pressable
      style={styles.credit}
      disabled={!url}
      onPress={() => {
        if (url) void Linking.openURL(url);
      }}
      accessibilityRole={url ? 'link' : undefined}
      testID="photo-credit"
    >
      <Text variant="bodySmall" style={styles.creditText}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  addOnCover: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    padding: 10,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  strip: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  thumb: { width: 64, height: 64, borderRadius: radius.sm },
  marked: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  addTile: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  importing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  viewerLabel: { color: palette.white, paddingHorizontal: spacing.md },
  credit: { position: 'absolute', bottom: spacing.xl, left: spacing.md, right: spacing.md },
  creditText: { color: palette.white, textAlign: 'center' },
});
