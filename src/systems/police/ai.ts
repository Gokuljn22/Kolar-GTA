import { clamp, wrapAngle } from '../../core/math';
import type { DriveInput } from '../../core/vehicleTypes';
import type { Obstacle } from '../../core/trafficTypes';

/** Steering (-1..1, +1 = left) that turns heading `h` toward the point (tx, tz). */
export function steerToward(
  h: number,
  x: number,
  z: number,
  tx: number,
  tz: number,
  gain: number,
): number {
  const wanted = Math.atan2(tx - x, tz - z);
  return clamp(wrapAngle(wanted - h) * gain, -1, 1);
}

/** Throttle/brake to hold a target speed (m/s). Coasts inside a small dead band. */
export function speedInput(speed: number, target: number): Pick<DriveInput, 'thr' | 'brk'> {
  if (speed < target - 0.5) return { thr: true, brk: false };
  if (speed > target + 1) return { thr: false, brk: true };
  return { thr: false, brk: false };
}

/** Gap (m) to the nearest obstacle in a corridor straight ahead, or null. */
export function aheadGap(
  x: number,
  z: number,
  h: number,
  halfLen: number,
  halfWid: number,
  obstacles: readonly Obstacle[],
  look: number,
  margin: number,
  self: Obstacle | null,
): number | null {
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  let best: number | null = null;
  for (const o of obstacles) {
    if (o === self) continue;
    const dx = o.x - x;
    const dz = o.z - z;
    const along = dx * fx + dz * fz;
    if (along <= 0 || along > look + halfLen) continue;
    const lateral = Math.abs(dx * fz - dz * fx);
    const reach = halfWid + Math.max(o.halfX, o.halfZ) + margin;
    if (lateral >= reach) continue;
    const gap = along - halfLen - Math.max(o.halfX, o.halfZ);
    if (best === null || gap < best) best = gap;
  }
  return best;
}
