import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { spacing } from '@/theme';

import type { UrlImportError } from '../urlImport';

type Props = {
  loading: boolean;
  error: UrlImportError | null;
  onRead: (text: string) => void;
  onTypeInstead: () => void;
};

/** First step of the import: the link, and what to do when the page cannot be read. */
export function ImportLinkStep({ loading, error, onRead, onTypeInstead }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [text, setText] = useState('');

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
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
        <Button icon="pencil-outline" onPress={onTypeInstead} testID="import-type-instead">
          {t('import.link.typeInstead')}
        </Button>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
});
