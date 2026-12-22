/** Run by `npm run icons` after a change to `client/assets/app-icon.svg`. */
import { writeFileSync } from 'node:fs';

import { drawIcon, encodePng } from './icon-drawing.ts';
import { client_url, icon_svg, ICONS } from './icons.ts';

for (const { file, side_px, mark_scale } of ICONS) {
  const pixels = drawIcon(icon_svg, side_px, mark_scale);
  writeFileSync(new URL(file, client_url), encodePng(pixels, side_px));
  console.log(`Drew client/${file}, ${side_px} pixels a side.`);
}
