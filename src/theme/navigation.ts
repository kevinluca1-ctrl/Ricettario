import type { ComponentProps } from 'react';
import type { MD3Theme } from 'react-native-paper';
import { DarkTheme, DefaultTheme, type ThemeProvider } from 'expo-router/react-navigation';

type NavigationTheme = ComponentProps<typeof ThemeProvider>['value'];

/**
 * The app's colours for the frame around the screens. Without them it stays light grey, which
 * flashes between two screens in dark mode.
 */
export function navigationTheme({ dark, colors }: MD3Theme): NavigationTheme {
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.onSurface,
      border: colors.outlineVariant,
      notification: colors.error,
    },
  };
}
