import { clamp, wrapAngle } from '../../core/math';
import type { BehaviorCfg } from '../../core/rolesTypes';
import type { Agent } from './agent';

/** Faster than this (m/s) a person looks straight ahead. */
const EYES_FRONT_ABOVE = 2.8;

/** Pure: how far the head must turn (clamped) to look at a point from a body facing `heading`. */
export function turnToLook(
  x: number,
  z: number,
  heading: number,
  tx: number,
  tz: number,
  max: number,
): number {
  return clamp(wrapAngle(Math.atan2(tx - x, tz - z) - heading), -max, max);
}

/**
 * Where a person's head points: glancing around while standing or strolling, at the player when
 * they are close, at a horn they just heard. Runners look straight ahead. The head turns smoothly.
 */
export function updateLook(
  a: Agent,
  dt: number,
  time: number,
  player: { x: number; z: number },
  b: BehaviorCfg,
): void {
  let target = 0;
  if (a.state === 'normal' && a.speed <= EYES_FRONT_ABOVE) {
    target = Math.sin(time * b.glanceRate + a.id * 1.7) * b.glanceAmount;
    if (Math.hypot(player.x - a.x, player.z - a.z) < b.lookRange) {
      target = turnToLook(a.x, a.z, a.h, player.x, player.z, b.lookMax);
    }
    if (a.bb.attention > 0) {
      a.bb.attention -= dt;
      target = turnToLook(a.x, a.z, a.h, a.focusX, a.focusZ, b.lookMax);
    }
  }
  const step = b.lookRate * dt;
  a.lookYaw += clamp(target - a.lookYaw, -step, step);
}
