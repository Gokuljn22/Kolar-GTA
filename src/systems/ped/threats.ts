const EPSILON = 1e-6;

export interface Threat {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
}

/** True when a fast vehicle is close and its heading points at the pedestrian. */
export function isHeadingAt(
  t: Threat,
  px: number,
  pz: number,
  range: number,
  minSpeed: number,
  headingCos: number,
): boolean {
  if (t.speed < minSpeed) return false;
  const dx = px - t.x;
  const dz = pz - t.z;
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < EPSILON) return true;
  return (t.vx * dx + t.vz * dz) / (t.speed * dist) >= headingCos;
}

/** Unit direction to dodge sideways: perpendicular to the vehicle's path, on the pedestrian's side. */
export function dodgeDirection(t: Threat, px: number, pz: number): { x: number; z: number } {
  const len = Math.hypot(t.vx, t.vz) || 1;
  const perp = { x: -t.vz / len, z: t.vx / len };
  const side = Math.sign((px - t.x) * perp.x + (pz - t.z) * perp.z) || 1;
  return { x: perp.x * side, z: perp.z * side };
}

/** Unit direction straight away from a point (for horns). */
export function awayFrom(
  fromX: number,
  fromZ: number,
  px: number,
  pz: number,
): { x: number; z: number } {
  const dx = px - fromX;
  const dz = pz - fromZ;
  const len = Math.hypot(dx, dz);
  return len < EPSILON ? { x: 1, z: 0 } : { x: dx / len, z: dz / len };
}
