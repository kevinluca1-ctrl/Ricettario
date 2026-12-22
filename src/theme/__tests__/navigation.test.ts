import { darkTheme, lightTheme } from '..';
import { navigationTheme } from '../navigation';

// Seen in the last check before 1.0: the frame around the screens stayed light grey in dark mode
// and flashed between two screens.
it('puts the app colours behind the screens, in light and dark', () => {
  for (const theme of [lightTheme, darkTheme]) {
    const { dark, colors } = navigationTheme(theme)!;
    expect(dark).toBe(theme.dark);
    expect(colors.background).toBe(theme.colors.background);
    expect(colors.card).toBe(theme.colors.background);
    expect(colors.text).toBe(theme.colors.onSurface);
  }
});
