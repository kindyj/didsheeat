import { crc32, deflateSync } from 'node:zlib';

/** Every shape in `client/assets/app-icon.svg` is a rectangle, its corners round or not. */
interface Shape {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  color: [number, number, number];
}

/** The side of the drawing's own square, its `viewBox`. */
const DRAWING_SIDE = 512;
/** Each pixel is the average of this many points across and down, which smooths the edges. */
const POINTS_PER_SIDE = 4;

const RECTANGLE =
  /<rect id="[\w-]+" x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" rx="(\d+)" fill="#([\da-f]{6})" \/>/g;

function readShapes(svg: string): Shape[] {
  const shapes = [...svg.matchAll(RECTANGLE)].map(([, ...texts]) => {
    const [left = 0, top = 0, width = 0, height = 0, radius = 0] = texts.map(Number);
    const hex = Number.parseInt(texts[5] ?? '', 16);
    const color: Shape['color'] = [hex >> 16, (hex >> 8) & 255, hex & 255];
    return { left, top, width, height, radius, color };
  });
  // Nothing may be left out without a word, such as a circle drawn in later.
  const drawn = svg.match(/<(?!\/|svg\b)/g)?.length;
  if (shapes.length === 0 || shapes.length !== drawn) {
    throw new Error('The icon holds something other than rectangles written as the others are.');
  }
  return shapes;
}

function covers({ left, top, width, height, radius }: Shape, x: number, y: number): boolean {
  const outside_x = Math.max(left + radius - x, 0, x - (left + width - radius));
  const outside_y = Math.max(top + radius - y, 0, y - (top + height - radius));
  if (radius === 0) return outside_x === 0 && outside_y === 0;
  return outside_x ** 2 + outside_y ** 2 <= radius ** 2;
}

/**
 * The drawing as a square of red, green and blue bytes. `mark_scale` shrinks the mark towards the
 * middle and leaves the first shape, the ground, to fill the square.
 */
export function drawIcon(svg: string, side_px: number, mark_scale = 1): Buffer {
  const [ground, ...mark] = readShapes(svg);
  const pixels = Buffer.alloc(side_px * side_px * 3);
  const middle = DRAWING_SIDE / 2;
  const toDrawing = (point: number) =>
    middle + (((point + 0.5) / POINTS_PER_SIDE / side_px) * DRAWING_SIDE - middle) / mark_scale;

  for (let index = 0; index < side_px * side_px; index += 1) {
    const sums: [number, number, number] = [0, 0, 0];
    for (let point = 0; point < POINTS_PER_SIDE ** 2; point += 1) {
      const x = toDrawing((index % side_px) * POINTS_PER_SIDE + (point % POINTS_PER_SIDE));
      const y = toDrawing(
        Math.floor(index / side_px) * POINTS_PER_SIDE + Math.floor(point / POINTS_PER_SIDE),
      );
      const color = (mark.findLast((shape) => covers(shape, x, y)) ?? ground)?.color ?? sums;
      sums[0] += color[0];
      sums[1] += color[1];
      sums[2] += color[2];
    }
    pixels.set(
      sums.map((sum) => Math.round(sum / POINTS_PER_SIDE ** 2)),
      index * 3,
    );
  }
  return pixels;
}

/** A PNG without transparency, which an iPhone's home screen would show as black. */
export function encodePng(pixels: Buffer, side_px: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side_px, 0);
  header.writeUInt32BE(side_px, 4);
  // Eight bits a colour, red, green and blue.
  header.set([8, 2], 8);

  const row_length = side_px * 3;
  const rows = Array.from({ length: side_px }, (_, row) =>
    // Each row starts with the number of its filter: none.
    Buffer.concat([Buffer.of(0), pixels.subarray(row * row_length, (row + 1) * row_length)]),
  );
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, body: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, checksum]);
}
