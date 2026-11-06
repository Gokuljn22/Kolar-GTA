import type { FollowDef, Obstacle, ObstacleKind } from '../../core/trafficTypes';
import { project, type Lane } from './lanes';

export interface Ahead {
  /** Bumper-to-bumper distance, m (can be negative when overlapping). */
  gap: number;
  kind: ObstacleKind;
}

/** Speed that keeps a safe gap: 0 inside stopGap, then grows with the extra gap. */
export function targetSpeed(
  gap: number,
  cruise: number,
  f: Pick<FollowDef, 'stopGap' | 'headway'>,
): number {
  if (gap <= f.stopGap) return 0;
  return Math.min(cruise, (gap - f.stopGap) / f.headway);
}

/** Nearest obstacle in front of a vehicle at lane position `s` (null if the road is clear). */
export function nearestAhead(
  lane: Lane,
  s: number,
  halfLen: number,
  halfWid: number,
  obstacles: readonly Obstacle[],
  self: Obstacle | null,
  f: Pick<FollowDef, 'margin' | 'lookAhead'>,
  ignoreVehicles: boolean,
): Ahead | null {
  let best: Ahead | null = null;
  for (const o of obstacles) {
    if (o === self || (ignoreVehicles && o.kind === 'vehicle')) continue;
    const rel = project(lane, o.x, o.z);
    const along = lane.axis === 'x' ? o.halfX : o.halfZ;
    const across = lane.axis === 'x' ? o.halfZ : o.halfX;
    if (Math.abs(rel.lat) >= halfWid + across + f.margin) continue;
    const ds = rel.s - s;
    if (ds <= 0) continue;
    const gap = ds - halfLen - along;
    if (gap > f.lookAhead) continue;
    if (!best || gap < best.gap) best = { gap, kind: o.kind };
  }
  return best;
}
