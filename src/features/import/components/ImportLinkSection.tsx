import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { AiBlock } from '@/features/account/useAiAccess';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { spacing } from '@/theme';
import { StableTextInput } from '@/ui';

import type { AiError } from '../ai/aiClient';
import { findUrl, type UrlImportError } from '../urlImport';
import { AiHint } from './AiHint';

/** Shortest pasted text the AI reader is offered for; anything shorter is a typo or a link. */
const MIN_AI_TEXT = 40;

type Props = {
  loading: boolean;
  error: UrlImportError | AiError | null;
  /** Visible text of the page that had no recipe data, when there is one. */
  pageText: string | null;
  /** Why the AI is not open, or null. */
  blocked: AiBlock | null;
  onRead: (text: string) => void;
  /** `text` is what the AI reads; `pasted` is the field's content (for the source address). */
  onReadWithAi: (text: string, pasted: string) => void;
  onOpenSettings: () => void;
  onTypeInstead: () => void;
  /** The link of a recipe that could not be read among several. */
  initialText?: string;
};

/** The link or pasted text of a recipe, and what to do when the page cannot be read. */
export function ImportLinkSection({
  loading,
  error,
  pageText,
  blocked,
  onRead,
  onReadWithAi,
  onOpenSettings,
  onTypeInstead,
  initialText = '',
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { t: tg } = useTranslation('guide');
  const [text, setText] = useState(initialText);
  useGuideFact('startText', text);
  // The AI reads the page text of a page without recipe data, or text the user pasted.
  const pasted = text.trim();
  const aiText =
    pageText && pageText.length >= MIN_AI_TEXT
      ? pageText
      : !findUrl(pasted) && pasted.length >= MIN_AI_TEXT
        ? pasted
        : null;

  return (
    <View style={styles.content}>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('import.link.body')}
      </Text>
      <GuideHint
        at="aiText.paste"
        action={{ label: tg('example.insert'), onPress: () => setText(tg('example.text')) }}
      />
      <GuideTarget at="aiText.paste" shape="pill">
        <StableTextInput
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
      </GuideTarget>
      {error ? (
        <HelperText type="error" testID="import-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {aiText !== null ? (
        blocked === null ? (
          <GuideTarget at="aiText.read" shape="pill">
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
          </GuideTarget>
        ) : (
          <AiHint blocked={blocked} onOpenSettings={onOpenSettings} testID="import-sign-in-hint" />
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
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
});
