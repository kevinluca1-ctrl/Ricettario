import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactElement } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PaperProvider } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { ErrorCatcher } from '@/components/ErrorCatcher';
import { DatabaseProvider } from '@/db/DatabaseProvider';
import { warmUpDatabase } from '@/db/warmUp';
import { initI18n, loadLanguagePreference, type Language, type LanguagePreference } from '@/i18n';
import { AutoBackupWatcher } from '@/features/backup/AutoBackupWatcher';
import { BatchWatcher } from '@/features/batch/BatchWatcher';
import { FeedbackWatcher } from '@/features/feedback/FeedbackWatcher';
import { DraftHost } from '@/features/drafts/DraftHost';
import { GuideFrame } from '@/features/guide/GuideFrame';
import { HelpButton } from '@/features/help/HelpButton';
import type { HelpTopic } from '@/features/help/topics';
import { ShareIntentBridge } from '@/features/import/ShareIntentBridge';
import { NewsGate } from '@/features/news/NewsGate';
import { NameTranslationWatcher } from '@/features/translation/NameTranslationWatcher';
import { TrashHost } from '@/features/trash/TrashHost';
import { WelcomeGate } from '@/features/welcome/WelcomeGate';
import { useThumbnailBackfill } from '@/features/photos/useThumbnailBackfill';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { initMonitoring } from '@/lib/monitoring';
import { darkTheme, lightTheme } from '@/theme';
import { navigationTheme } from '@/theme/navigation';
import { UpdateWatcher } from '@/features/updates/UpdateWatcher';

// A reload or deep link to a recipe still gets the tabs underneath it (back arrow works).
export const unstable_settings = { anchor: '(tabs)' };

type Boot = { preference: LanguagePreference; language: Language };

const monitoring = initMonitoring();

function RootLayout() {
  const scheme = useColorScheme();
  const theme = scheme === 'dark' ? darkTheme : lightTheme;
  const [boot, setBoot] = useState<Boot | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      // Unreadable settings must not keep the app from starting: then the phone's language counts.
      const preference = await loadLanguagePreference().catch(() => 'system' as const);
      const language = await initI18n(preference);
      // A database that cannot be opened is reported by DatabaseProvider.
      await warmUpDatabase().catch(() => undefined);
      if (active) setBoot({ preference, language });
    })();
    return () => {
      active = false;
    };
  }, []);

  // Render nothing until the language is known, so text never flashes in the wrong language.
  if (!boot) return null;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <LanguageProvider initialPreference={boot.preference} initialLanguage={boot.language}>
        <PaperProvider theme={theme}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <ErrorCatcher outermost>
            <PreferencesProvider>
              <DatabaseProvider>
                <ThemeProvider value={navigationTheme(theme)}>
                  <AppStack />
                </ThemeProvider>
              </DatabaseProvider>
            </PreferencesProvider>
          </ErrorCatcher>
        </PaperProvider>
      </LanguageProvider>
    </GestureHandlerRootView>
  );
}

/** One broken screen shows its own message; the way back and the rest of the app stay. */
const catchErrors = ({ children }: { children: ReactElement }) => (
  <ErrorCatcher>{children}</ErrorCatcher>
);

/** The "?" in the bar of a screen. */
const help = (topic: HelpTopic) =>
  function ScreenHelp() {
    return <HelpButton topic={topic} />;
  };

function AppStack() {
  const { t } = useTranslation('recipes');
  const { t: tp } = useTranslation('pantry');
  const { t: td } = useTranslation('discover');
  const { t: tc } = useTranslation();
  const { t: tg } = useTranslation('guide');
  const { t: tn } = useTranslation('news');
  useThumbnailBackfill();
  const theme = useColorScheme() === 'dark' ? darkTheme : lightTheme;
  return (
    <>
      <ShareIntentBridge />
      <AutoBackupWatcher />
      <NameTranslationWatcher />
      <UpdateWatcher />
      <WelcomeGate />
      <NewsGate />
      <TrashHost />
      <DraftHost />
      <BatchWatcher />
      <FeedbackWatcher />
      <GuideFrame>
        <Stack
          screenLayout={catchErrors}
          screenOptions={{
            headerStyle: { backgroundColor: theme.colors.background },
            headerTintColor: theme.colors.onSurface,
            headerShadowVisible: false,
            headerTitleStyle: { fontWeight: '600', fontSize: 18 },
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: tc('app.name') }} />
          <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="news/index" options={{ title: tn('title') }} />
          <Stack.Screen
            name="news/pictures"
            options={{ headerShown: false, animation: 'fade', title: '' }}
          />
          <Stack.Screen name="guide" options={{ title: tg('title') }} />
          <Stack.Screen name="settings/[section]" options={{ title: '' }} />
          <Stack.Screen name="tour" options={{ title: '' }} />
          <Stack.Screen
            name="recipe/new"
            options={{ title: t('form.newTitle'), headerRight: help('form') }}
          />
          <Stack.Screen
            name="recipe/import"
            options={{ title: t('import.title'), headerRight: help('newRecipe') }}
          />
          <Stack.Screen
            name="recipe/recognize"
            options={{ title: t('recognize.title'), headerRight: help('recognize') }}
          />
          <Stack.Screen
            name="recipe/batch"
            options={{ title: t('batch.title'), headerRight: help('batch') }}
          />
          <Stack.Screen name="feedback" options={{ title: tc('feedback.title') }} />
          <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
          <Stack.Screen name="recipe/[id]/index" options={{ title: '' }} />
          <Stack.Screen
            name="recipe/[id]/edit"
            options={{ title: t('form.editTitle'), headerRight: help('form') }}
          />
          <Stack.Screen
            name="recipe/[id]/optimize"
            options={{ title: t('optimize.title'), headerRight: help('optimize') }}
          />
          <Stack.Screen
            name="recipe/[id]/illustrate"
            options={{ title: t('illustrate.title'), headerRight: help('illustrate') }}
          />
          <Stack.Screen name="recipe/[id]/translate" options={{ title: '' }} />
          <Stack.Screen
            name="recipe/[id]/diet"
            options={{ title: t('dietVariant.title'), headerRight: help('diet') }}
          />
          <Stack.Screen
            name="recipe/[id]/family"
            options={{ title: t('family.title'), headerRight: help('family') }}
          />
          <Stack.Screen
            name="recipe/[id]/pantry"
            options={{ title: tp('check.title'), headerRight: help('check') }}
          />
          <Stack.Screen
            name="pantry/scan"
            options={{ title: tp('scan.title'), headerRight: help('scan') }}
          />
          <Stack.Screen
            name="pantry/prices"
            options={{ title: tp('prices.title'), headerRight: help('prices') }}
          />
          <Stack.Screen
            name="pantry/foods"
            options={{ title: tp('foods.title'), headerRight: help('foods') }}
          />
          <Stack.Screen
            name="pantry/homes"
            options={{ title: tp('homes.title'), headerRight: help('homes') }}
          />
          <Stack.Screen
            name="profile/index"
            options={{ title: tc('profile.title'), headerRight: help('profile') }}
          />
          <Stack.Screen
            name="profile/edit"
            options={{ title: tc('profile.edit'), headerRight: help('profile') }}
          />
          <Stack.Screen
            name="trash"
            options={{ title: tc('trash.title'), headerRight: help('trash') }}
          />
          <Stack.Screen name="privacy" options={{ title: tc('privacy.title') }} />
          <Stack.Screen
            name="pantry/dictate"
            options={{ title: tp('dictate.title'), headerRight: help('dictate') }}
          />
          <Stack.Screen
            name="pantry/shelf"
            options={{ title: tp('shelf.title'), headerRight: help('shelf') }}
          />
          <Stack.Screen name="discover/[kind]/[id]" options={{ title: '' }} />
          <Stack.Screen
            name="discover/collections"
            options={{ title: td('collections.title'), headerRight: help('collections') }}
          />
          <Stack.Screen
            name="discover/arrange"
            options={{ title: td('arrange.title'), headerRight: help('arrange') }}
          />
          <Stack.Screen
            name="discover/mine"
            options={{ title: '', headerRight: help('collection') }}
          />
          <Stack.Screen
            name="discover/dish/[id]"
            options={{ title: '', headerRight: help('dish') }}
          />
          <Stack.Screen
            name="pantry/receipt"
            options={{ title: tp('receipt.title'), headerRight: help('receipt') }}
          />
          <Stack.Screen name="recipe/[id]/cook" options={{ title: t('cooking.title') }} />
        </Stack>
      </GuideFrame>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

// Sentry catches render errors and measures startup only when it is configured.
export default monitoring ? Sentry.wrap(RootLayout) : RootLayout;
