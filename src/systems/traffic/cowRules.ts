import type { CowDef, CowSpot } from '../../core/trafficTypes';
import type { Aabb } from '../../core/townTypes';
import { circleVsAabb } from '../collision';

/**
 * Where a cow walks when it hears a horn: sideways off the road, away from the player.
 * Tries the preferred side first, then the other; shortens the walk until it is free.
 */
export function fleeTarget(
  spot: Pick<CowSpot, 'axis' | 'roadCenter'>,
  x: number,
  z: number,
  playerX: number,
  playerZ: number,
  def: Pick<CowDef, 'fleeDistance' | 'fleeStep' | 'lateralDeadzone' | 'halfSize'>,
  statics: readonly Aabb[],
): { x: number; z: number } | null {
  const lat = spot.axis === 'z' ? x : z;
  const playerLat = spot.axis === 'z' ? playerX : playerZ;
  const away =
    Math.abs(lat - playerLat) < def.lateralDeadzone ? lat - spot.roadCenter : lat - playerLat;
  const preferred = Math.sign(away) || 1;
  for (const side of [preferred, -preferred]) {
    for (let d = def.fleeDistance; d >= def.fleeStep; d -= def.fleeStep) {
      const target = lat + side * d;
      const tx = spot.axis === 'z' ? target : x;
      const tz = spot.axis === 'z' ? z : target;
      if (!statics.some((b) => circleVsAabb(tx, tz, def.halfSize, b))) return { x: tx, z: tz };
    }
  }
  return null;
}
