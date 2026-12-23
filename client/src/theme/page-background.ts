import { PALETTES, type ThemeName } from './palettes';

/**
 * Colours the browser's own page, which shows around the app when it is pulled past its end, the
 * scroll bars, and the bar above the app where the browser takes its colour from the page.
 * `client/public/index.html` does it for dark until the app runs. An iPhone app has no page.
 */
export function paintPageBackground(theme_name: ThemeName): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.backgroundColor = PALETTES[theme_name].ground;
  document.documentElement.style.colorScheme = theme_name;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', PALETTES[theme_name].ground);
}
