import { PALETTES, type ThemeName } from './palettes';

/**
 * Colours the browser's own page, which shows around the app when it is pulled past its end, and
 * the scroll bars. `client/public/index.html` does it for dark until the app runs. An iPhone app has
 * no page.
 */
export function paintPageBackground(theme_name: ThemeName): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.backgroundColor = PALETTES[theme_name].ground;
  document.documentElement.style.colorScheme = theme_name;
}
