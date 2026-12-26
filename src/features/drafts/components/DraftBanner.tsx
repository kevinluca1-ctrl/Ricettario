import { StyleSheet } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { momentOf } from '@/lib/days';
import { Card } from '@/ui';

/** On top of a screen that goes on with a draft: since when, and the way to drop it. */
export function DraftBanner({ at, onDiscard }: { at: number; onDiscard: () => void }) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  return (
    <Card padded testID="draft-banner">
      <Text variant="titleSmall">{t('draft.resumedTitle')}</Text>
      <Text variant="bodyMedium">{t('draft.resumed', { date: momentOf(at, language) })}</Text>
      <Button
        icon="delete-outline"
        style={styles.button}
        onPress={onDiscard}
        testID="draft-discard"
      >
        {t('draft.discard')}
      </Button>
    </Card>
  );
}

const styles = StyleSheet.create({ button: { alignSelf: 'flex-start' } });
