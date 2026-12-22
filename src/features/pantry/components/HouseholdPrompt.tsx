// Asked once when the first household item (non-food) shows up: track such items or not. With
// "do not ask again" the answer is kept as the setting; without it the question comes back.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Checkbox, Dialog, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

type Props = {
  visible: boolean;
  /** `track`: the user wants household items; `remember`: do not ask again. */
  onAnswer: (track: boolean, remember: boolean) => void;
};

export function HouseholdPrompt({ visible, onAnswer }: Props) {
  const { t } = useTranslation('pantry');
  const [remember, setRemember] = useState(false);
  if (!visible) return null;
  return (
    <Portal>
      <Dialog visible onDismiss={() => onAnswer(false, false)} testID="household-prompt">
        <Dialog.Title>{t('household.promptTitle')}</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">{t('household.promptBody')}</Text>
          <View style={styles.remember}>
            <Checkbox.Item
              label={t('household.dontAsk')}
              status={remember ? 'checked' : 'unchecked'}
              position="leading"
              onPress={() => setRemember((value) => !value)}
              testID="household-remember"
              style={styles.check}
            />
          </View>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={() => onAnswer(false, remember)} testID="household-no">
            {t('household.no')}
          </Button>
          <Button mode="contained" onPress={() => onAnswer(true, remember)} testID="household-yes">
            {t('household.yes')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  remember: { marginTop: spacing.md },
  check: { paddingHorizontal: 0 },
});
