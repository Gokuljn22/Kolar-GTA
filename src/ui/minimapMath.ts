export interface MapView {
  /** Player world position and heading (0 = +z). */
  x: number;
  z: number;
  h: number;
  /** Pixels per metre. */
  scale: number;
  /** Canvas centre. */
  cx: number;
  cy: number;
}

/**
 * Pure: world point -> canvas pixel, with the map rotated so the player's heading points up.
 * Screen-right is world (-cos h, sin h); up is world (sin h, cos h).
 */
export function toMap(v: MapView, wx: number, wz: number): { u: number; v: number } {
  const dx = wx - v.x;
  const dz = wz - v.z;
  const s = Math.sin(v.h);
  const c = Math.cos(v.h);
  return { u: v.cx + v.scale * (-c * dx + s * dz), v: v.cy - v.scale * (s * dx + c * dz) };
}

/** Pure: keep a point inside a circle, sliding it to the edge along the line from the centre. */
export function clampToCircle(
  u: number,
  v: number,
  cx: number,
  cy: number,
  radius: number,
): { u: number; v: number; clamped: boolean } {
  const dx = u - cx;
  const dy = v - cy;
  const dist = Math.hypot(dx, dy);
  if (dist <= radius) return { u, v, clamped: false };
  return { u: cx + (dx / dist) * radius, v: cy + (dy / dist) * radius, clamped: true };
}

/** Pure: pixels per metre for a canvas that shows `range` metres from centre to edge. */
export const scaleFor = (size: number, range: number): number => size / 2 / range;
