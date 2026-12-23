import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { startChapter } from '@/features/guide/store';
import { PhotoCollage } from '@/features/welcome/PhotoCollage';
import { SETTING_KEYS, writeSetting } from '@/lib/storage';
import { palette, spacing } from '@/theme';
import { Wordmark } from '@/ui';

/** The first thing a new user sees. Always dark: the text stands on photos. */
export default function WelcomeScreen() {
  const { t } = useTranslation('welcome');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // However it is left (a button, the back gesture), it does not come back by itself.
  useEffect(
    () => () => {
      void writeSetting(SETTING_KEYS.welcomeSeen, 'true');
    },
    [],
  );

  return (
    <View style={styles.screen} testID="welcome">
      <StatusBar style="light" />
      <PhotoCollage />
      <Animated.View
        entering={FadeInDown.duration(600)}
        style={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Wordmark width={Math.min(width - 2 * spacing.xl, 340)} onPhoto />
        <Text variant="titleLarge" style={styles.title}>
          {t('title')}
        </Text>
        <Text variant="bodyLarge" style={styles.body}>
          {t('body')}
        </Text>
        <View style={styles.actions}>
          <Button
            mode="contained"
            buttonColor={palette.terracotta}
            textColor={palette.white}
            contentStyle={styles.button}
            onPress={() => {
              router.back();
              startChapter('recipe');
            }}
            testID="welcome-guide"
          >
            {t('startTour')}
          </Button>
          <Button
            textColor={palette.white}
            contentStyle={styles.button}
            onPress={() => router.back()}
            testID="welcome-skip"
          >
            {t('skip')}
          </Button>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.night950 },
  content: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: 12,
  },
  title: { alignSelf: 'stretch', textAlign: 'center', color: palette.white, marginTop: spacing.md },
  body: { alignSelf: 'stretch', textAlign: 'center', color: palette.night50 },
  actions: { alignSelf: 'stretch', gap: spacing.xs, marginTop: spacing.md },
  button: { minHeight: 52 },
});
