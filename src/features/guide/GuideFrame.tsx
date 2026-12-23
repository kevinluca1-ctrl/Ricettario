import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuideBar } from './GuideBar';
import { useGuide } from './store';

/** The screens of the app, and the bar of the guide below them. */
export function GuideFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const guided = useGuide().chapter !== null;
  // The bar keeps clear of the system's buttons, so the screens above it need not.
  return (
    <>
      <SafeAreaInsetsContext.Provider value={guided ? { ...insets, bottom: 0 } : insets}>
        <View style={styles.screens}>{children}</View>
      </SafeAreaInsetsContext.Provider>
      <GuideBar />
    </>
  );
}

const styles = StyleSheet.create({ screens: { flex: 1 } });
