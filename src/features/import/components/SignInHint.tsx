import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, ListRow } from '@/ui';

export const openAccount = () => router.push('/settings/online');

/**
 * Stands in place of an AI action while nobody is signed in: says why, and leads there. The same
 * everywhere, so nobody meets a grey button without a way on.
 */
export function SignInHint({
  onOpenSettings = openAccount,
  inCard = false,
  testID,
}: {
  onOpenSettings?: () => void;
  /** Already on a card: only the row. */
  inCard?: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  const row = (
    <ListRow
      icon="account-circle-outline"
      title={t('signIn.title')}
      description={t('signIn.body')}
      onPress={onOpenSettings}
      testID={`${testID}-settings`}
    />
  );
  return inCard ? <View testID={testID}>{row}</View> : <Card testID={testID}>{row}</Card>;
}
