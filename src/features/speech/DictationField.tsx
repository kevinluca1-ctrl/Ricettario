import { useEffect, useRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { StableTextInput } from '@/ui';

import { useDictation } from './useDictation';

type Props = {
  label: string;
  value: string;
  onChange: (text: string) => void;
  maxLength: number;
  disabled?: boolean;
  onListening?: (listening: boolean) => void;
  testID: string;
};

/** Speak, read what was understood, correct it by hand. Without a microphone it is a text field. */
export function DictationField({
  label,
  value,
  onChange,
  maxLength,
  disabled = false,
  onListening,
  testID,
}: Props) {
  const { t } = useTranslation('common');
  const theme = useTheme();
  const text = useRef(value);
  useEffect(() => {
    text.current = value;
  }, [value]);
  const speech = useDictation((heard) => {
    const before = text.current.trimEnd();
    text.current = `${before}${before ? ' ' : ''}${heard}`.slice(0, maxLength);
    onChange(text.current);
  });
  const { listening } = speech;
  const report = useRef(onListening);
  useEffect(() => {
    report.current = onListening;
  });
  useEffect(() => report.current?.(listening), [listening]);
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <View style={styles.field}>
      {speech.available ? (
        <Button
          mode={listening ? 'contained' : 'contained-tonal'}
          icon={listening ? 'stop' : 'microphone'}
          disabled={disabled}
          contentStyle={styles.mic}
          onPress={listening ? speech.stop : speech.start}
          testID={`${testID}-mic`}
        >
          {listening ? t('speech.stop') : value.trim() ? t('speech.more') : t('speech.start')}
        </Button>
      ) : (
        <HelperText type="info" testID={`${testID}-no-mic`}>
          {t('speech.noModule')}
        </HelperText>
      )}
      {listening ? (
        <Text style={muted} accessibilityLiveRegion="polite" testID={`${testID}-interim`}>
          {speech.interim || t('speech.listening')}
        </Text>
      ) : null}
      {speech.problem ? (
        <View>
          <HelperText type="error" testID={`${testID}-problem`}>
            {t(`speech.problems.${speech.problem}`)}
          </HelperText>
          {speech.problem === 'permission' ? (
            <Button icon="cog-outline" onPress={() => void Linking.openSettings()}>
              {t('speech.openSettings')}
            </Button>
          ) : null}
        </View>
      ) : null}
      {speech.downloading ? <HelperText type="info">{t('speech.downloading')}</HelperText> : null}
      <Text variant="labelLarge">{label}</Text>
      <StableTextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(next) => {
          text.current = next;
          onChange(next);
        }}
        multiline
        maxLength={maxLength}
        editable={!listening}
        disabled={disabled}
        style={styles.text}
        testID={testID}
      />
      <Portal>
        <Dialog visible={speech.asking !== null} onDismiss={speech.decline}>
          <Dialog.Title>{t('speech.service.title')}</Dialog.Title>
          <Dialog.Content style={styles.field}>
            <Text variant="bodyMedium">{t('speech.service.body')}</Text>
            {speech.asking?.downloadable ? (
              <Text variant="bodyMedium">{t('speech.service.downloadBody')}</Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions style={styles.actions}>
            <Button onPress={speech.decline}>{t('speech.service.cancel')}</Button>
            {speech.asking?.downloadable ? (
              <Button onPress={speech.download} testID={`${testID}-download`}>
                {t('speech.service.download')}
              </Button>
            ) : null}
            <Button onPress={speech.allowService} testID={`${testID}-allow-service`}>
              {t('speech.service.allow')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  mic: { minHeight: 52 },
  text: { minHeight: 160 },
  actions: { flexWrap: 'wrap' },
});
