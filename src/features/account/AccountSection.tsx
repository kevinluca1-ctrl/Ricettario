import { useState } from 'react';
import { Button, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { CardGroup, ConfirmDialog, ListRow, Message, StableTextInput } from '@/ui';

import { deleteAccount, sendLoginLink, signOut, verifyLoginCode, type LoginError } from './account';
import { useAccount } from './useAccount';
import { useAiAccess } from './useAiAccess';

/** Settings block: optional sign-in for the features that need an account. */
export function AccountSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { configured, email: signedIn, ready } = useAccount();
  const { open, blocked, unlimited } = useAiAccess();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [code, setCode] = useState('');
  const [codeWrong, setCodeWrong] = useState(false);
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!configured || !ready) return null;

  const onSend = async () => {
    setBusy(true);
    setError(null);
    const result = await sendLoginLink(email);
    setBusy(false);
    if (result.ok) setSent(true);
    else setError(result.error);
  };

  const onVerify = async () => {
    setBusy(true);
    setCodeWrong(false);
    const ok = await verifyLoginCode(email, code);
    setBusy(false);
    // On success the account hook sees the new session and the signed-in view takes over.
    if (!ok) setCodeWrong(true);
  };

  const onDelete = async () => {
    setAsking(false);
    setDeleting(true);
    const result = await deleteAccount();
    setDeleting(false);
    if (result === 'deleted') {
      // The sign-in form comes back empty, not with the address and code of the deleted account.
      setEmail('');
      setSent(false);
      setCode('');
      setMessage(t('settings.account.deleted'));
    } else {
      setMessage(
        t(
          result === 'offline'
            ? 'settings.account.errors.offline'
            : 'settings.account.deleteFailed',
        ),
      );
    }
  };

  const note = (
    <Portal>
      <Message text={message} onDismiss={() => setMessage(null)} testID="account-message" />
    </Portal>
  );

  if (signedIn) {
    return (
      <>
        <CardGroup title={t('settings.account.title')}>
          <ListRow
            icon="account-circle-outline"
            title={t('settings.account.signedIn', { email: signedIn })}
            testID="account-email"
          />
          {open ? (
            <ListRow
              divider
              icon="creation-outline"
              title={t(unlimited ? 'settings.account.unlimited' : 'settings.account.aiOpen')}
              description={t(
                unlimited ? 'settings.account.unlimitedHint' : 'settings.account.aiOpenHint',
              )}
              testID="account-ai-open"
            />
          ) : blocked === 'ai_no_access' ? (
            <ListRow
              divider
              icon="email-lock-outline"
              title={t('aiAccess.title')}
              description={t('aiAccess.body')}
              testID="account-ai-closed"
            />
          ) : null}
          <ListRow
            plain
            divider
            icon="logout"
            title={t('settings.account.signOut')}
            disabled={deleting}
            onPress={() => void signOut()}
            testID="sign-out"
          />
          <ListRow
            plain
            divider
            destructive
            icon="account-remove-outline"
            title={t('settings.account.delete')}
            disabled={deleting}
            onPress={() => setAsking(true)}
            testID="delete-account"
          />
        </CardGroup>
        <ConfirmDialog
          visible={asking}
          title={t('settings.account.deleteTitle')}
          body={t('settings.account.deleteBody')}
          cancelLabel={t('settings.account.deleteCancel')}
          confirmLabel={t('settings.account.deleteConfirm')}
          onCancel={() => setAsking(false)}
          onConfirm={() => void onDelete()}
          destructive
          confirmTestID="confirm-delete-account"
        />
        {note}
      </>
    );
  }

  return (
    <>
      <CardGroup title={t('settings.account.title')} padded>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('settings.account.description')}
        </Text>
        <StableTextInput
          label={t('settings.account.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          error={!!error}
          disabled={busy}
          testID="account-email-input"
        />
        {error ? (
          <HelperText type="error" testID="account-error">
            {t(`settings.account.errors.${error}`)}
          </HelperText>
        ) : null}
        {sent ? (
          <HelperText type="info" testID="account-sent">
            {t('settings.account.sent')}
          </HelperText>
        ) : null}
        {sent ? (
          <>
            <StableTextInput
              label={t('settings.account.code')}
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoCorrect={false}
              error={codeWrong}
              disabled={busy}
              testID="account-code-input"
            />
            {codeWrong ? (
              <HelperText type="error" testID="account-code-error">
                {t('settings.account.codeWrong')}
              </HelperText>
            ) : null}
            <Button
              mode="contained-tonal"
              icon="key-outline"
              disabled={busy || code.replace(/\s/g, '').length < 6}
              onPress={() => void onVerify()}
              testID="verify-login-code"
            >
              {t('settings.account.verify')}
            </Button>
          </>
        ) : null}
        <Button
          mode="contained"
          icon="email-fast-outline"
          loading={busy}
          disabled={busy || email.trim() === ''}
          onPress={() => void onSend()}
          testID="send-login-link"
        >
          {t('settings.account.send')}
        </Button>
      </CardGroup>
      {note}
    </>
  );
}
