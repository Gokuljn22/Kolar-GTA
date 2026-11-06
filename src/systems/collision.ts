import { clamp } from '../core/math';
import type { Aabb } from '../core/townTypes';
import type { CollisionShape, VehicleState } from '../core/vehicleTypes';

export interface Hit {
  nx: number;
  nz: number;
  depth: number;
}

/** Circle vs box in the XZ plane. Returns push-out normal and depth, or null. */
export function circleVsAabb(cx: number, cz: number, r: number, b: Aabb): Hit | null {
  if (b.round) return circleVsDisc(cx, cz, r, b);
  const dx = cx - clamp(cx, b.minX, b.maxX);
  const dz = cz - clamp(cz, b.minZ, b.maxZ);
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 0) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, nz: dz / d, depth: r - d };
  }
  // Centre is inside the box: leave through the nearest face.
  const faces: Hit[] = [
    { nx: -1, nz: 0, depth: cx - b.minX + r },
    { nx: 1, nz: 0, depth: b.maxX - cx + r },
    { nx: 0, nz: -1, depth: cz - b.minZ + r },
    { nx: 0, nz: 1, depth: b.maxZ - cz + r },
  ];
  return faces.reduce((best, f) => (f.depth < best.depth ? f : best));
}

/**
 * Push the vehicle out of boxes and bounce its velocity.
 * Returns the hardest impact speed (m/s) along a contact normal, 0 if none.
 */
export function collideVehicle(
  s: VehicleState,
  shape: CollisionShape,
  boxes: readonly Aabb[],
): number {
  let impact = 0;
  for (const offset of shape.offsets) {
    for (const b of boxes) {
      const cx = s.x + Math.sin(s.h) * offset;
      const cz = s.z + Math.cos(s.h) * offset;
      const hit = circleVsAabb(cx, cz, shape.radius, b);
      if (!hit) continue;
      s.x += hit.nx * hit.depth;
      s.z += hit.nz * hit.depth;
      const vn = s.vx * hit.nx + s.vz * hit.nz;
      if (vn < 0) {
        s.vx -= (1 + shape.restitution) * vn * hit.nx;
        s.vz -= (1 + shape.restitution) * vn * hit.nz;
        impact = Math.max(impact, -vn);
      }
    }
  }
  return impact;
}

/** Push a circle (x, z) out of boxes. No bounce: used for people on foot. */
export function pushOutCircle(
  p: { x: number; z: number },
  radius: number,
  groups: readonly (readonly Aabb[])[],
): void {
  for (const boxes of groups) {
    for (const b of boxes) {
      const hit = circleVsAabb(p.x, p.z, radius, b);
      if (!hit) continue;
      p.x += hit.nx * hit.depth;
      p.z += hit.nz * hit.depth;
    }
  }
}

/** Circle vs a round collider (a disc stored as its bounding box with `round` set). */
function circleVsDisc(cx: number, cz: number, r: number, b: Aabb): Hit | null {
  const ox = (b.minX + b.maxX) / 2;
  const oz = (b.minZ + b.maxZ) / 2;
  const reach = (b.maxX - b.minX) / 2 + r;
  const dx = cx - ox;
  const dz = cz - oz;
  const dist = Math.hypot(dx, dz);
  if (dist >= reach) return null;
  if (dist === 0) return { nx: 1, nz: 0, depth: reach };
  return { nx: dx / dist, nz: dz / dist, depth: reach - dist };
}
