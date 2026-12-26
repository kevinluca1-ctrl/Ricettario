import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiBlock } from '@/features/account/useAiAccess';
import { resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import { Chip } from '@/ui';

import type { AiError } from '../ai/aiClient';
import { MAX_FILES } from '../ai/extract';
import type { DocumentError } from '../filePrep';
import type { UrlImportError } from '../urlImport';
import { AiHint } from './AiHint';

/** `too_many`: more pages were chosen than one recipe can have. */
export type FilesProblem = DocumentError | 'too_many';

type Props = {
  /** Scans of one recipe in page order. */
  pages: readonly StoredPhoto[];
  /** A chosen PDF or Word file (instead of scans). */
  documentName: string | null;
  busy: boolean;
  loading: boolean;
  /** Why the AI is not open, or null. */
  blocked: AiBlock | null;
  problem: 'cameraDenied' | 'importFailed' | FilesProblem | null;
  /** Why reading failed, from the server or the AI. */
  error: UrlImportError | AiError | null;
  onCamera: () => void;
  onGallery: () => void;
  onPickDocument: () => void;
  onMovePage: (index: number, by: -1 | 1) => void;
  onRemovePage: (index: number) => void;
  onClearDocument: () => void;
  onRead: () => void;
  onOpenSettings: () => void;
};

/**
 * Import from photos or a file: up to 10 scans of one recipe (front and back of a card, a
 * two-page spread) in page order, or one PDF or Word file. Read by the AI as one draft.
 */
export function ImportFilesSection({
  pages,
  documentName,
  busy,
  loading,
  blocked,
  problem,
  error,
  onCamera,
  onGallery,
  onPickDocument,
  onMovePage,
  onRemovePage,
  onClearDocument,
  onRead,
  onOpenSettings,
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
    too_many: t('import.files.errors.too_many', { count: MAX_FILES }),
  };

  return (
    <View style={styles.section} testID="import-files">
      <Text variant="bodySmall" style={muted}>
        {t('import.files.body', { count: MAX_FILES })}
      </Text>
      <View style={styles.sources}>
        <Button
          mode="outlined"
          icon="camera-outline"
          disabled={photosOff}
          onPress={onCamera}
          testID="import-files-camera"
        >
          {pages.length > 0 ? t('import.files.nextPage') : t('photos.camera')}
        </Button>
        <Button
          mode="outlined"
          icon="image-multiple-outline"
          disabled={photosOff}
          onPress={onGallery}
          testID="import-files-gallery"
        >
          {t('photos.gallery')}
        </Button>
        <Button
          mode="outlined"
          icon="file-document-outline"
          disabled={documentOff}
          onPress={onPickDocument}
          testID="import-files-document"
        >
          {t('import.files.document')}
        </Button>
      </View>
      {problem ? (
        <HelperText type="error" testID="import-files-problem">
          {problemText[problem]}
        </HelperText>
      ) : null}
      {error ? (
        <HelperText type="error" testID="import-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {pages.length > 0 ? (
        <Text variant="labelLarge" testID="import-page-count">
          {t('import.files.counted', { count: pages.length, most: MAX_FILES })}
        </Text>
      ) : null}
      {pages.length > 1 ? (
        <Text variant="bodySmall" style={muted}>
          {t('import.files.order')}
        </Text>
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
        blocked === null ? (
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
          <AiHint
            blocked={blocked}
            onOpenSettings={onOpenSettings}
            testID="import-files-sign-in-hint"
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  strip: { gap: spacing.sm },
  page: { alignItems: 'center', gap: spacing.xs },
  thumb: { width: 84, height: 112, borderRadius: radius.sm },
  pageActions: { flexDirection: 'row' },
});
