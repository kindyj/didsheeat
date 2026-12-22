import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PALETTES } from './palettes.ts';

/** The contrast ratio of WCAG 2: 1 for the same colour, 21 for black on white. */
function contrast(one: string, other: string): number {
  const [darker = 0, lighter = 0] = [one, other].map(luminance).sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const level = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return level <= 0.04045 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

for (const [name, palette] of Object.entries(PALETTES)) {
  test(`every word can be read in ${name}`, () => {
    for (const ground of [palette.ground, palette.raised]) {
      for (const words of [palette.text, palette.quiet, palette.link, palette.danger]) {
        assert.ok(contrast(words, ground) >= 4.5, `${words} on ${ground}`);
      }
      assert.ok(contrast(palette.line, ground) >= 3, `the line ${palette.line} on ${ground}`);
    }
    for (const fill of [palette.lamp, palette.dusk, palette.danger]) {
      assert.ok(contrast(palette.on_fill, fill) >= 4.5, `${palette.on_fill} on ${fill}`);
    }
  });
}
