import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

import { PALETTES } from '../theme/index.ts';
import { drawIcon } from './icon-drawing.ts';
import { client_url, icon_svg, ICONS } from './icons.ts';

/** The size and the bytes of a PNG as `encodePng` writes them. */
function readPng(file: string) {
  const png = readFileSync(new URL(file, client_url));
  const side_px = png.readUInt32BE(16);
  const start = png.indexOf('IDAT');
  const rows = inflateSync(png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4)));
  const row_length = side_px * 3 + 1;
  const pixels = Buffer.concat(
    Array.from({ length: side_px }, (_, row) =>
      rows.subarray(row * row_length + 1, (row + 1) * row_length),
    ),
  );
  return { side_px, height_px: png.readUInt32BE(20), pixels };
}

for (const { file, side_px, mark_scale } of ICONS) {
  test(`${file} is the drawing as it is now; if not, run npm run icons`, () => {
    const icon = readPng(file);
    assert.deepEqual([icon.side_px, icon.height_px], [side_px, side_px]);
    assert.ok(icon.pixels.equals(drawIcon(icon_svg, side_px, mark_scale)));
  });
}

test("the ground of every icon is the dark theme's", () => {
  const ground = Buffer.from(PALETTES.dark.ground.slice(1), 'hex');
  for (const { file } of ICONS) assert.ok(readPng(file).pixels.subarray(0, 3).equals(ground), file);
});

test('a system may cut the maskable icon to any shape without touching the mark', () => {
  const { side_px, pixels } = readPng('public/icon-maskable-512.png');
  const ground = pixels.subarray(0, 3);
  // The part every shape keeps: https://www.w3.org/TR/appmanifest/#icon-masks
  const kept_radius = side_px * 0.4;
  for (let index = 0; index < side_px ** 2; index += 1) {
    if (pixels.subarray(index * 3, index * 3 + 3).equals(ground)) continue;
    const x = (index % side_px) + 0.5 - side_px / 2;
    const y = Math.floor(index / side_px) + 0.5 - side_px / 2;
    assert.ok(Math.hypot(x, y) < kept_radius, `the mark reaches ${x}, ${y}`);
  }
});

test('a drawing that holds another kind of shape is refused', () => {
  const with_circle = icon_svg.replace('</svg>', '<circle r="9" /></svg>');
  assert.throws(() => drawIcon(with_circle, 48), /other than rectangles/);
});

test('the manifest names icons that are there, at the size it says, one of them maskable', () => {
  const text = readFileSync(new URL('public/manifest.webmanifest', client_url), 'utf8');
  const { icons, ...manifest } = JSON.parse(text);
  for (const { src, sizes, type } of icons) {
    const { side_px } = readPng(`public${src}`);
    assert.deepEqual([sizes, type], [`${side_px}x${side_px}`, 'image/png']);
  }
  assert.deepEqual(
    icons.map(({ sizes, purpose = 'any' }: { sizes: string; purpose?: string }) => [
      sizes,
      purpose,
    ]),
    [
      ['192x192', 'any'],
      ['512x512', 'any'],
      ['512x512', 'maskable'],
    ],
  );
  assert.equal(manifest.name, 'Did She Eat');
  assert.equal(manifest.short_name, 'Did She Eat');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope], ['/', '/', '/']);
});

test('the page names the manifest and the icon for an iPhone, and runs no script of its own', () => {
  const page = readFileSync(new URL('public/index.html', client_url), 'utf8');
  assert.ok(page.includes('<link rel="manifest" href="/manifest.webmanifest" />'));
  assert.ok(page.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />'));
  assert.ok(!page.includes('<script'));
});
