import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { AiBlock } from '@/features/account/useAiAccess';
import { Card, ListRow } from '@/ui';

import { SignInHint } from './SignInHint';

/**
 * Stands in place of an AI action that is not open: the way to sign in, or, for an account that is
 * not approved, that the AI needs an invitation (docs/adr/0033). Nothing when the AI is open.
 */
export function AiHint({
  blocked,
  onOpenSettings,
  inCard = false,
  testID,
}: {
  blocked: AiBlock | null;
  onOpenSettings?: () => void;
  /** Already on a card: only the row. */
  inCard?: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  if (blocked === null) return null;
  if (blocked === 'ai_sign_in') {
    return <SignInHint onOpenSettings={onOpenSettings} inCard={inCard} testID={testID} />;
  }
  const row = (
    <ListRow
      icon="email-lock-outline"
      title={t('aiAccess.title')}
      description={t('aiAccess.body')}
      testID={`${testID}-no-access`}
    />
  );
  return inCard ? <View testID={testID}>{row}</View> : <Card testID={testID}>{row}</Card>;
}
