import { View } from 'react-native';
import { Button, HelperText } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/** Shown instead of an AI action while nobody is signed in. */
export function SignInHint({
  onOpenSettings,
  testID,
}: {
  onOpenSettings: () => void;
  testID: string;
}) {
  const { t } = useTranslation('recipes');
  return (
    <View>
      <HelperText type="info" testID={testID}>
        {t('import.link.signInHint')}
      </HelperText>
      <Button icon="cog-outline" onPress={onOpenSettings} testID={`${testID}-settings`}>
        {t('import.link.openSettings')}
      </Button>
    </View>
  );
}
