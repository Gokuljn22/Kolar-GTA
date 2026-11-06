/** Colour helpers working in plain sRGB 0..255 triples. */
export type Rgb = readonly [number, number, number];

const BYTE = 255;
const GREEN_SHIFT = 8;
const RED_SHIFT = 16;

export function parseHex(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> RED_SHIFT) & BYTE, (n >> GREEN_SHIFT) & BYTE, n & BYTE];
}

export function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export const scaleRgb = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export function toHexInt(c: Rgb): number {
  const ch = (v: number): number => Math.max(0, Math.min(BYTE, Math.round(v)));
  return (ch(c[0]) << RED_SHIFT) | (ch(c[1]) << GREEN_SHIFT) | ch(c[2]);
}
