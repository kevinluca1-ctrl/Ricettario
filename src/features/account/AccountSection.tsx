import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, List, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { spacing } from '@/theme';

import { sendLoginLink, signOut, type LoginError } from './account';
import { useAccount } from './useAccount';

/** Settings block: optional sign-in for the features that need an account. */
export function AccountSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { configured, email: signedIn, ready } = useAccount();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);

  if (!configured || !ready) return null;

  const onSend = async () => {
    setBusy(true);
    setError(null);
    const result = await sendLoginLink(email);
    setBusy(false);
    if (result.ok) setSent(true);
    else setError(result.error);
  };

  return (
    <List.Section>
      <List.Subheader>{t('settings.account.title')}</List.Subheader>
      <View style={styles.body}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('settings.account.description')}
        </Text>
        {signedIn ? (
          <>
            <Text variant="bodyLarge" testID="account-email">
              {t('settings.account.signedIn', { email: signedIn })}
            </Text>
            <Button mode="outlined" icon="logout" onPress={() => void signOut()} testID="sign-out">
              {t('settings.account.signOut')}
            </Button>
          </>
        ) : (
          <>
            <StableTextInput
              mode="outlined"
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
          </>
        )}
      </View>
    </List.Section>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.md, gap: spacing.sm },
});
