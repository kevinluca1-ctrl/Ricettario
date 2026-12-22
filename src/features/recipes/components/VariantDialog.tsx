import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { ActivityIndicator, Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { VARIANT_TYPES, type VariantType } from '@/db/schema/types';
import { spacing } from '@/theme';
import { Segmented } from '@/ui';

const STARTS = ['copy', 'import'] as const;

type Props = {
  parentTitle: string;
  busy: boolean;
  failed: boolean;
  onCreate: (options: { variantType: VariantType; title: string; variantSummary: string }) => void;
  /** Goes to the import with all its sources; the result becomes the variant. */
  onImport: (options: { variantType: VariantType; summary: string }) => void;
  onDismiss: () => void;
};

export function VariantDialog({ parentTitle, busy, failed, onCreate, onImport, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const [variantType, setVariantType] = useState<VariantType>('personal');
  const [title, setTitle] = useState(() => t('variant.defaultTitle', { title: parentTitle }));
  const [summary, setSummary] = useState('');
  const [start, setStart] = useState<(typeof STARTS)[number]>('copy');
  const copying = start === 'copy';
  const titleMissing = copying && title.trim() === '';

  return (
    <Portal>
      <Dialog visible onDismiss={busy ? undefined : onDismiss}>
        <Dialog.Title>{t('variant.create')}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text variant="labelLarge">{t('variant.start')}</Text>
          <Segmented
            value={start}
            onChange={setStart}
            options={STARTS.map((value) => ({
              value,
              label: t(`variant.starts.${value}`),
              testID: `variant-start-${value}`,
            }))}
          />
          <Text variant="bodyMedium">
            {copying ? t('variant.explain') : t('variant.explainImport')}
          </Text>
          <Text variant="labelLarge">{t('variant.type')}</Text>
          <Segmented
            value={variantType}
            onChange={setVariantType}
            options={VARIANT_TYPES.map((type) => ({
              value: type,
              label: t(`variant.types.${type}`),
            }))}
          />
          {copying ? (
            <StableTextInput
              label={t('variant.title')}
              value={title}
              onChangeText={setTitle}
              error={titleMissing}
              testID="variant-title"
            />
          ) : null}
          {titleMissing ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
          <StableTextInput
            label={t('variant.summary')}
            value={summary}
            onChangeText={setSummary}
            multiline
            testID="variant-summary"
          />
          {failed ? <HelperText type="error">{t('variant.failed')}</HelperText> : null}
          {busy ? <ActivityIndicator /> : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss} disabled={busy}>
            {t('variant.cancel')}
          </Button>
          <Button
            disabled={busy || titleMissing}
            testID="variant-create"
            onPress={() =>
              copying
                ? onCreate({ variantType, title: title.trim(), variantSummary: summary })
                : onImport({ variantType, summary })
            }
          >
            {copying ? t('variant.confirm') : t('variant.next')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
});
