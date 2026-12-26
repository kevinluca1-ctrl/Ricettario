import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, spacing } from '@/theme';
import { Wordmark } from '@/ui';

import { PhotoCollage } from './PhotoCollage';

type Action = { label: string; onPress: () => void; testID: string };
type Props = {
  title: string;
  body: string;
  /** The way on, in the accent colour. */
  main: Action;
  /** The way past it. */
  skip: Action;
  children?: ReactNode;
  testID?: string;
};

/** A full screen with the logo over drifting photos. Always dark: the text stands on photos. */
export function PhotoCover({ title, body, main, skip, children, testID }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.screen} testID={testID}>
      <StatusBar style="light" />
      <PhotoCollage />
      <Animated.View
        entering={FadeInDown.duration(600)}
        style={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Wordmark width={Math.min(width - 2 * spacing.xl, 340)} onPhoto />
        <Text variant="titleLarge" style={styles.title}>
          {title}
        </Text>
        <Text variant="bodyLarge" style={styles.body}>
          {body}
        </Text>
        <View style={styles.actions}>
          <Button
            mode="contained"
            buttonColor={palette.terracotta}
            textColor={palette.white}
            contentStyle={styles.button}
            onPress={main.onPress}
            testID={main.testID}
          >
            {main.label}
          </Button>
          <Button
            textColor={palette.white}
            contentStyle={styles.button}
            onPress={skip.onPress}
            testID={skip.testID}
          >
            {skip.label}
          </Button>
        </View>
        {children}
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
