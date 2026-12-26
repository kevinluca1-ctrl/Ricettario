/**
 * Design tokens. Warm neutrals with a terracotta accent; olive for quiet facts, amber for
 * "soon", leaf green for what was added to a recipe. All colours used in the app should come from here (via the Paper theme).
 */
export const palette = {
  terracotta: '#A8472E',
  terracottaLight: '#E8A48F',
  olive: '#5F6B3A',
  oliveLight: '#C3CE9C',
  amber: '#8A5A00',
  amberLight: '#F2C063',
  sand50: '#FBF8F5',
  sand100: '#F3EDE7',
  sand200: '#E7DED6',
  sand300: '#D3C7BD',
  sand500: '#85776C',
  sand700: '#574B43',
  sand900: '#221C18',
  night950: '#13100E',
  night900: '#1D1916',
  night800: '#27221E',
  night700: '#322B26',
  night600: '#463D36',
  night400: '#9B8D82',
  night200: '#CFC3B9',
  night50: '#F4EDE7',
  /** Accounts of family and friends. */
  violet: '#7A4FC0',
  violetLight: '#C4A5F2',
  leaf: '#4B8B2C',
  leafLight: '#A3D977',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 16,
  lg: 24,
  /** Fully round ends (chips, pills, search). */
  full: 999,
} as const;

/**
 * How far the labels of two buttons side by side grow with the system font (`maxFontSizeMultiplier`).
 * They share one row; beyond this the words would be cut.
 */
export const PAIRED_LABEL = 1.15;
