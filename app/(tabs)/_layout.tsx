import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorCatcher } from '@/components/ErrorCatcher';
import type { StepId } from '@/features/guide/chapters';
import { GuideTarget } from '@/features/guide/GuideTarget';

const SETTINGS_STEPS: readonly StepId[] = [
  'backup.open',
  'aiDraft.signIn',
  'aiText.signIn',
  'aiFill.signIn',
];

const catchErrors = ({ children }: { children: ReactElement }) => (
  <ErrorCatcher>{children}</ErrorCatcher>
);

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Filled icon in a pill for the current tab, outline for the others. */
function tabIcon(name: IconName, activeName: IconName, guide: readonly StepId[] = []) {
  return function TabIcon({ focused }: { focused: boolean }) {
    const theme = useTheme();
    return (
      <GuideTarget at={guide} shape="pill">
        <View
          style={[styles.indicator, focused && { backgroundColor: theme.colors.primaryContainer }]}
        >
          <MaterialCommunityIcons
            name={focused ? activeName : name}
            color={focused ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant}
            size={24}
          />
        </View>
      </GuideTarget>
    );
  };
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenLayout={catchErrors}
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.onSurface,
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerTitleStyle: styles.title,
        tabBarStyle: {
          backgroundColor: theme.colors.elevation.level1,
          borderTopWidth: 0,
          elevation: 0,
          height: 64 + insets.bottom,
          paddingTop: 6,
        },
        tabBarIconStyle: styles.icon,
        tabBarLabelStyle: styles.label,
        // The bar has a fixed height; a very large system font would cut the words off.
        tabBarAllowFontScaling: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.colors.onSurface,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.recipes'),
          tabBarIcon: tabIcon('book-open-variant-outline', 'book-open-variant'),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{ title: t('tabs.discover'), tabBarIcon: tabIcon('compass-outline', 'compass') }}
      />
      <Tabs.Screen
        name="pantry"
        options={{
          title: t('tabs.pantry'),
          tabBarIcon: tabIcon('fridge-outline', 'fridge', ['pantry.open']),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: tabIcon('cog-outline', 'cog', SETTINGS_STEPS),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  icon: { width: 64, height: 32 },
  indicator: {
    width: 64,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12, fontWeight: '600' },
});
