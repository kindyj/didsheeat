import { readFileSync } from 'node:fs';

/** The client's own folder. */
export const client_url = new URL('../../', import.meta.url);

/** The one drawing that every icon is made from. */
export const icon_svg = readFileSync(new URL('assets/app-icon.svg', client_url), 'utf8');

/**
 * What a system that cuts an icon to its own shape is given: the mark at this scale lies inside the
 * circle that every shape keeps.
 */
const MASKABLE_SCALE = 0.8;

export const ICONS = [
  { file: 'public/icon-192.png', side_px: 192, mark_scale: 1 },
  { file: 'public/icon-512.png', side_px: 512, mark_scale: 1 },
  { file: 'public/icon-maskable-512.png', side_px: 512, mark_scale: MASKABLE_SCALE },
  { file: 'public/apple-touch-icon.png', side_px: 180, mark_scale: 1 },
  // Expo makes `favicon.ico` from this one.
  { file: 'assets/images/favicon.png', side_px: 48, mark_scale: 1 },
];
