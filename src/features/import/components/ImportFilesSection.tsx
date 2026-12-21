import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import { CardGroup, Chip, ListRow } from '@/ui';

import { MAX_FILES } from '../ai/extract';
import type { DocumentError } from '../filePrep';

type Props = {
  /** Scans of one recipe in page order. */
  pages: readonly StoredPhoto[];
  /** A chosen PDF or Word file (instead of scans). */
  documentName: string | null;
  busy: boolean;
  loading: boolean;
  signedIn: boolean;
  problem: 'cameraDenied' | 'importFailed' | DocumentError | null;
  onCamera: () => void;
  onGallery: () => void;
  onPickDocument: () => void;
  onMovePage: (index: number, by: -1 | 1) => void;
  onRemovePage: (index: number) => void;
  onClearDocument: () => void;
  onRead: () => void;
  onOpenSettings: () => void;
  onRecognize: () => void;
};

/**
 * Import from photos or a file: up to 6 scans of one recipe (front and back of a card, a
 * two-page spread) in page order, or one PDF or Word file. Read by the AI as one draft.
 */
export function ImportFilesSection({
  pages,
  documentName,
  busy,
  loading,
  signedIn,
  problem,
  onCamera,
  onGallery,
  onPickDocument,
  onMovePage,
  onRemovePage,
  onClearDocument,
  onRead,
  onOpenSettings,
  onRecognize,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  const hasInput = pages.length > 0 || documentName !== null;
  const photosOff = loading || busy || documentName !== null || pages.length >= MAX_FILES;
  const documentOff = loading || busy || pages.length > 0;
  const problemText = {
    cameraDenied: t('photos.cameraDenied'),
    importFailed: t('photos.importFailed'),
    unsupported: t('import.files.errors.unsupported'),
    too_large: t('import.files.errors.too_large'),
    unreadable: t('import.files.errors.unreadable'),
  };

  return (
    <View style={styles.section} testID="import-files">
      <CardGroup title={t('import.files.title')}>
        <ListRow
          icon="camera-outline"
          title={t('photos.camera')}
          description={t('import.files.body', { count: MAX_FILES })}
          disabled={photosOff}
          onPress={onCamera}
          testID="import-files-camera"
        />
        <ListRow
          divider
          icon="image-multiple-outline"
          title={t('photos.gallery')}
          disabled={photosOff}
          onPress={onGallery}
          testID="import-files-gallery"
        />
        <ListRow
          divider
          icon="file-document-outline"
          title={t('import.files.document')}
          disabled={documentOff}
          onPress={onPickDocument}
          testID="import-files-document"
        />
        <ListRow
          divider
          icon="camera-iris"
          title={t('recognize.entry')}
          description={t('recognize.entryHint')}
          onPress={onRecognize}
          testID="import-recognize"
        />
      </CardGroup>
      {problem ? (
        <HelperText type="error" testID="import-files-problem">
          {problemText[problem]}
        </HelperText>
      ) : null}
      {pages.length > 0 ? (
        <ScrollView horizontal contentContainerStyle={styles.strip} testID="import-pages">
          {pages.map((page, index) => (
            <View key={page.path} style={styles.page}>
              <Image
                source={{ uri: resolvePhotoUri(page.thumbPath ?? page.path) }}
                style={styles.thumb}
                contentFit="cover"
                accessibilityLabel={t('import.files.page', { index: index + 1 })}
              />
              <Text variant="labelSmall" style={muted}>
                {t('import.files.page', { index: index + 1 })}
              </Text>
              <View style={styles.pageActions}>
                <IconButton
                  icon="arrow-left"
                  size={18}
                  disabled={index === 0 || loading}
                  accessibilityLabel={t('import.files.moveEarlier')}
                  onPress={() => onMovePage(index, -1)}
                  testID={`import-page-earlier-${index}`}
                />
                <IconButton
                  icon="close"
                  size={18}
                  disabled={loading}
                  accessibilityLabel={t('import.files.remove')}
                  onPress={() => onRemovePage(index)}
                  testID={`import-page-remove-${index}`}
                />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {documentName ? (
        <Chip
          icon="file-document-outline"
          onClose={loading ? undefined : onClearDocument}
          testID="import-document"
        >
          {documentName}
        </Chip>
      ) : null}
      {hasInput ? (
        signedIn ? (
          <Button
            mode="contained"
            icon="creation-outline"
            loading={loading}
            disabled={loading || busy}
            onPress={onRead}
            testID="import-read-files"
          >
            {loading ? t('import.link.readingWithAi') : t('import.link.readWithAi')}
          </Button>
        ) : (
          <>
            <HelperText type="info" testID="import-files-sign-in-hint">
              {t('import.link.signInHint')}
            </HelperText>
            <Button icon="cog-outline" onPress={onOpenSettings} testID="import-files-open-settings">
              {t('import.link.openSettings')}
            </Button>
          </>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  strip: { gap: spacing.sm },
  page: { alignItems: 'center', gap: spacing.xs },
  thumb: { width: 84, height: 112, borderRadius: radius.sm },
  pageActions: { flexDirection: 'row' },
});
