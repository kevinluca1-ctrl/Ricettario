import { Stack, useLocalSearchParams } from 'expo-router';
import type { ComponentType } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { DietProfileSection } from '@/features/diets/DietProfileSection';
import { HelpButton } from '@/features/help/HelpButton';
import { AboutSettings } from '@/features/settings/AboutSettings';
import { DataSettings } from '@/features/settings/DataSettings';
import { DisplaySettings } from '@/features/settings/DisplaySettings';
import { OnlineSettings } from '@/features/settings/OnlineSettings';
import { SETTINGS_SECTIONS, type SettingsSection } from '@/features/settings/sections';
import { ShoppingSettings } from '@/features/settings/ShoppingSettings';
import { spacing } from '@/theme';

const PAGES: Record<SettingsSection, ComponentType> = {
  display: DisplaySettings,
  food: DietProfileSection,
  shopping: ShoppingSettings,
  online: OnlineSettings,
  data: DataSettings,
  about: AboutSettings,
};

/** One topic of the settings. */
export default function SettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const { t } = useTranslation();
  const key = SETTINGS_SECTIONS.find((one) => one.key === section)?.key ?? 'display';
  const Page = PAGES[key];
  return (
    <>
      <Stack.Screen
        options={{
          title: t(`settings.sections.${key}.title`),
          headerRight: () =>
            key === 'online' || key === 'data' ? <HelpButton topic={key} /> : null,
        }}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Page />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
});
