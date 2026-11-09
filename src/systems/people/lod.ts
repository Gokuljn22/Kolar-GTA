import type { LodCfg } from '../../core/rolesTypes';

/** Anything with a position and a level-of-detail slot. */
export interface LodSubject {
  x: number;
  z: number;
  lod: 0 | 1 | 2;
}

/**
 * Pure: give each person a level of detail by distance from the player.
 * 2 = full animation (within `fullRange`, and only the nearest `maxFull` of them),
 * 1 = animated every few frames (up to `reducedRange`), 0 = hidden and simulated cheaply.
 * `scratch` is reused to avoid allocating every step.
 */
export function assignLod(
  people: readonly LodSubject[],
  player: { x: number; z: number },
  cfg: LodCfg,
  scratch: { s: LodSubject; d: number }[] = [],
): void {
  scratch.length = 0;
  for (const s of people) scratch.push({ s, d: Math.hypot(s.x - player.x, s.z - player.z) });
  scratch.sort((a, b) => a.d - b.d);
  let full = 0;
  for (const { s, d } of scratch) {
    if (d <= cfg.fullRange && full < cfg.maxFull) {
      s.lod = 2;
      full++;
    } else {
      s.lod = d <= cfg.reducedRange ? 1 : 0;
    }
  }
}
