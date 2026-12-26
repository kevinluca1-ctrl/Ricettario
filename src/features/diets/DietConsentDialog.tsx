import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

import { dietText } from './dietWords';
import type { DietQuestion } from './useDietConsent';

/** Asked once before diet and allergies go to the AI. Both answers are equally easy to give. */
export function DietConsentDialog({ question }: { question: DietQuestion }) {
  const { t } = useTranslation();
  const { t: tr } = useTranslation('recipes');
  return (
    <Portal>
      <Dialog
        visible={question.visible}
        onDismiss={question.onDismiss}
        style={styles.dialog}
        testID="diet-consent"
      >
        <Dialog.Title>{t('dietConsent.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text variant="bodyMedium">{t('dietConsent.what')}</Text>
            <Text variant="bodyMedium" style={styles.list} testID="diet-consent-list">
              {dietText(question.words, tr)}
            </Text>
            <Text variant="bodyMedium">{t('dietConsent.where')}</Text>
            <Text variant="bodyMedium">{t('dietConsent.choice')}</Text>
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions style={styles.actions}>
          <Button onPress={() => question.onAnswer(false)} testID="diet-consent-no">
            {t('dietConsent.no')}
          </Button>
          <Button onPress={() => question.onAnswer(true)} testID="diet-consent-yes">
            {t('dietConsent.yes')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '85%' },
  scroll: { paddingHorizontal: 0 },
  content: { gap: 12, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  list: { fontWeight: '600' },
  actions: { flexWrap: 'wrap' },
});
