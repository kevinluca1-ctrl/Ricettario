import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { completeLogin, loginCode } from '@/features/account/account';
import { spacing } from '@/theme';

/** Opened by the sign-in link (ricettario://auth/callback?code=...). */
export default function AuthCallbackScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ code?: string; error?: string }>();
  const [exchangeFailed, setFailed] = useState(false);
  const code = loginCode(params);
  const failed = !code || exchangeFailed;

  useEffect(() => {
    if (!code) return;
    let active = true;
    void completeLogin(code).then((ok) => {
      if (!active) return;
      if (ok) router.replace('/settings/online');
      else setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <View style={styles.container}>
      {failed ? (
        <>
          <Text variant="bodyLarge" testID="auth-failed">
            {t('settings.account.linkFailed')}
          </Text>
          <Button mode="contained" onPress={() => router.replace('/settings/online')}>
            {t('settings.account.back')}
          </Button>
        </>
      ) : (
        <ActivityIndicator />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
});
