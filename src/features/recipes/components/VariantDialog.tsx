import { useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Dialog,
  HelperText,
  Portal,
  SegmentedButtons,
  Text,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import type { VariantType } from '@/db/schema/types';
import { spacing } from '@/theme';

/** Phase 1 offers manual variants; dietary variants arrive with AI support in Phase 4. */
const MANUAL_TYPES = ['personal', 'regional'] as const satisfies readonly VariantType[];

type Props = {
  parentTitle: string;
  busy: boolean;
  failed: boolean;
  onCreate: (options: { variantType: VariantType; title: string; variantSummary: string }) => void;
  onDismiss: () => void;
};

export function VariantDialog({ parentTitle, busy, failed, onCreate, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const [variantType, setVariantType] = useState<VariantType>('personal');
  const [title, setTitle] = useState(() => t('variant.defaultTitle', { title: parentTitle }));
  const [summary, setSummary] = useState('');
  const titleMissing = title.trim() === '';

  return (
    <Portal>
      <Dialog visible onDismiss={busy ? undefined : onDismiss}>
        <Dialog.Title>{t('variant.create')}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text variant="bodyMedium">{t('variant.explain')}</Text>
          <Text variant="labelLarge">{t('variant.type')}</Text>
          <SegmentedButtons
            value={variantType}
            onValueChange={(value) => setVariantType(value as VariantType)}
            buttons={MANUAL_TYPES.map((type) => ({
              value: type,
              label: t(`variant.types.${type}`),
            }))}
          />
          <StableTextInput
            mode="outlined"
            label={t('variant.title')}
            value={title}
            onChangeText={setTitle}
            error={titleMissing}
            testID="variant-title"
          />
          {titleMissing ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
          <StableTextInput
            mode="outlined"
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
            onPress={() => onCreate({ variantType, title: title.trim(), variantSummary: summary })}
          >
            {t('variant.confirm')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
});
