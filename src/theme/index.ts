import { configureFonts, MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

import { palette } from './tokens';

/** Clear steps between title, text and small print; headings are bold and set a little tighter. */
const fonts = configureFonts({
  config: {
    displaySmall: { fontWeight: '700', letterSpacing: -0.5 },
    headlineLarge: { fontWeight: '700', letterSpacing: -0.5 },
    headlineMedium: { fontWeight: '700', letterSpacing: -0.4 },
    headlineSmall: { fontWeight: '700', letterSpacing: -0.3 },
    titleLarge: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
    titleMedium: { fontWeight: '600', letterSpacing: 0 },
    titleSmall: { fontWeight: '600', letterSpacing: 0 },
    labelLarge: { fontWeight: '600', letterSpacing: 0 },
    labelMedium: { fontWeight: '600', letterSpacing: 0.1 },
    labelSmall: { fontWeight: '500', letterSpacing: 0.1 },
    bodyLarge: { letterSpacing: 0 },
    bodyMedium: { letterSpacing: 0 },
    bodySmall: { letterSpacing: 0.1 },
  },
});

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  fonts,
  colors: {
    ...MD3LightTheme.colors,
    primary: palette.terracotta,
    onPrimary: palette.white,
    primaryContainer: '#FBDDD3',
    onPrimaryContainer: '#4A1A0C',
    secondary: palette.olive,
    onSecondary: palette.white,
    secondaryContainer: '#E8ECD5',
    onSecondaryContainer: '#2B3212',
    tertiary: palette.amber,
    onTertiary: palette.white,
    tertiaryContainer: '#FFE7BC',
    onTertiaryContainer: '#3B2700',
    // The bar with "Undo" is dark on the light page and light on the dark one.
    inverseSurface: palette.sand900,
    inverseOnSurface: palette.sand50,
    inversePrimary: palette.terracottaLight,
    background: palette.sand50,
    onBackground: palette.sand900,
    surface: palette.sand50,
    onSurface: palette.sand900,
    surfaceVariant: palette.sand100,
    onSurfaceVariant: palette.sand700,
    outline: palette.sand500,
    outlineVariant: palette.sand200,
    // Cards are white on the warm page; Paper's own steps are tinted violet.
    elevation: {
      level0: 'transparent',
      level1: palette.white,
      level2: palette.white,
      level3: palette.white,
      level4: palette.white,
      level5: palette.white,
    },
  },
};

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  fonts,
  colors: {
    ...MD3DarkTheme.colors,
    primary: palette.terracottaLight,
    onPrimary: '#4A1709',
    primaryContainer: '#6E2F1D',
    onPrimaryContainer: '#FFDDD2',
    secondary: palette.oliveLight,
    onSecondary: '#2A3212',
    secondaryContainer: '#353B21',
    onSecondaryContainer: '#E1E8C6',
    tertiary: palette.amberLight,
    onTertiary: '#3F2A00',
    tertiaryContainer: '#4F3A10',
    onTertiaryContainer: '#FFE2AC',
    inverseSurface: palette.night50,
    inverseOnSurface: palette.night950,
    inversePrimary: palette.terracotta,
    background: palette.night950,
    onBackground: palette.night50,
    surface: palette.night950,
    onSurface: palette.night50,
    surfaceVariant: palette.night800,
    onSurfaceVariant: palette.night200,
    outline: palette.night400,
    outlineVariant: palette.night600,
    elevation: {
      level0: 'transparent',
      level1: palette.night900,
      level2: palette.night800,
      level3: palette.night800,
      level4: palette.night700,
      level5: palette.night700,
    },
  },
};

/** The ring and label of an account without AI limits. */
export const unlimitedColor = (theme: MD3Theme) =>
  theme.dark ? palette.violetLight : palette.violet;

/** Green for what is part of the recipe now: chosen tags, and fields that were filled in. */
export const addedColors = (theme: MD3Theme) =>
  theme.dark
    ? {
        line: palette.leafLight,
        glow: 'rgba(163, 217, 119, 0.45)',
        container: '#2C4219',
        onContainer: '#DDF2C8',
      }
    : {
        line: palette.leaf,
        glow: 'rgba(75, 139, 44, 0.45)',
        container: '#DDEFCF',
        onContainer: '#1E3B0D',
      };

export { PAIRED_LABEL, palette, radius, spacing } from './tokens';
