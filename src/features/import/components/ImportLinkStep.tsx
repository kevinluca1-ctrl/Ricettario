import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { CardGroup, StableTextInput } from '@/ui';

import type { AiError } from '../ai/aiClient';
import { findUrl, type UrlImportError } from '../urlImport';

/** Shortest pasted text the AI reader is offered for; anything shorter is a typo or a link. */
const MIN_AI_TEXT = 40;

type Props = {
  loading: boolean;
  error: UrlImportError | AiError | null;
  /** Visible text of the page that had no recipe data, when there is one. */
  pageText: string | null;
  signedIn: boolean;
  onRead: (text: string) => void;
  /** `text` is what the AI reads; `pasted` is the field's content (for the source address). */
  onReadWithAi: (text: string, pasted: string) => void;
  onOpenSettings: () => void;
  onTypeInstead: () => void;
  /** Below the link actions, e.g. the photo and file section. */
  footer?: ReactNode;
};

/** First step of the import: the link, and what to do when the page cannot be read. */
export function ImportLinkStep({
  loading,
  error,
  pageText,
  signedIn,
  onRead,
  onReadWithAi,
  onOpenSettings,
  onTypeInstead,
  footer = null,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [text, setText] = useState('');
  // The AI reads the page text of a page without recipe data, or text the user pasted.
  const pasted = text.trim();
  const aiText =
    pageText && pageText.length >= MIN_AI_TEXT
      ? pageText
      : !findUrl(pasted) && pasted.length >= MIN_AI_TEXT
        ? pasted
        : null;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <CardGroup title={t('import.link.title')} padded>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('import.link.body')}
        </Text>
        <StableTextInput
          mode="outlined"
          label={t('import.link.label')}
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          error={!!error}
          disabled={loading}
          testID="import-url"
        />
        {error ? (
          <HelperText type="error" testID="import-error">
            {t(`import.errors.${error}`)}
          </HelperText>
        ) : null}
        {aiText !== null ? (
          signedIn ? (
            <Button
              mode={error ? 'contained' : 'outlined'}
              icon="creation-outline"
              loading={loading}
              disabled={loading}
              onPress={() => onReadWithAi(aiText, pasted)}
              testID="import-read-ai"
            >
              {loading ? t('import.link.readingWithAi') : t('import.link.readWithAi')}
            </Button>
          ) : (
            <>
              <HelperText type="info" testID="import-sign-in-hint">
                {t('import.link.signInHint')}
              </HelperText>
              <Button icon="cog-outline" onPress={onOpenSettings} testID="import-open-settings">
                {t('import.link.openSettings')}
              </Button>
            </>
          )
        ) : null}
        <Button
          mode="contained"
          icon="download"
          loading={loading}
          disabled={loading || text.trim() === ''}
          onPress={() => onRead(text)}
          testID="import-read"
        >
          {loading ? t('import.link.reading') : t('import.link.read')}
        </Button>
        {error ? (
          <>
            {aiText === null ? (
              <HelperText type="info" testID="import-ai-hint">
                {t('import.link.aiHint')}
              </HelperText>
            ) : null}
            <Button icon="pencil-outline" onPress={onTypeInstead} testID="import-type-instead">
              {t('import.link.typeInstead')}
            </Button>
          </>
        ) : null}
      </CardGroup>
      {footer}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
});
