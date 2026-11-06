const CORNERS = 4;

/** Square sidewalk loop around a block, walked counter-clockwise from its (-x, -z) corner. */
export interface Loop {
  cx: number;
  cz: number;
  half: number;
  length: number;
}

export function makeLoop(cx: number, cz: number, half: number): Loop {
  return { cx, cz, half, length: CORNERS * 2 * half };
}

/** Point `s` metres along the loop (wraps). */
export function loopPoint(l: Loop, s: number): { x: number; z: number } {
  const side = 2 * l.half;
  const m = ((s % l.length) + l.length) % l.length;
  const edge = Math.min(CORNERS - 1, Math.floor(m / side));
  const t = m - edge * side;
  switch (edge) {
    case 0:
      return { x: l.cx - l.half + t, z: l.cz - l.half };
    case 1:
      return { x: l.cx + l.half, z: l.cz - l.half + t };
    case 2:
      return { x: l.cx + l.half - t, z: l.cz + l.half };
    default:
      return { x: l.cx - l.half, z: l.cz + l.half - t };
  }
}

/** Distance along the loop of the point closest to (x, z). */
export function nearestOnLoop(l: Loop, x: number, z: number): number {
  const side = 2 * l.half;
  let best = 0;
  let bestDist = Infinity;
  for (let edge = 0; edge < CORNERS; edge++) {
    const a = loopPoint(l, edge * side);
    const b = loopPoint(l, (edge + 1) * side);
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const t = Math.max(0, Math.min(side, ((x - a.x) * ex + (z - a.z) * ez) / side));
    const px = a.x + (ex / side) * t;
    const pz = a.z + (ez / side) * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      best = edge * side + t;
    }
  }
  return best;
}
