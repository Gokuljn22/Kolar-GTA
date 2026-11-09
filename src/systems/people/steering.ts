import { turnToward } from '../../core/math';
import type { Aabb } from '../../core/townTypes';

/** Anything that moves like a person: position, velocity, heading and body radius. */
export interface Body {
  x: number;
  z: number;
  vx: number;
  vz: number;
  h: number;
  radius: number;
}

export interface SteerCfg {
  /** Max change of velocity per second (m/s^2): people do not snap to a new velocity. */
  accel: number;
  /** Max turn rate of the body toward its movement direction (rad/s). */
  turnRate: number;
  /** Personal space (m) added to the two radii before people start to move apart. */
  space: number;
  /** How hard (as a share of walking speed) neighbours and obstacles push. */
  avoidGain: number;
  /** Slow down inside this distance (m) of the goal. */
  arriveDist: number;
}

export interface Goal {
  x: number;
  z: number;
  speed: number;
}

const EPSILON = 1e-6;
const MOVING = 0.12;

/** Pure: velocity toward a goal, easing off as it gets close. */
export function seek(b: Body, g: Goal, arriveDist: number): { vx: number; vz: number } {
  const dx = g.x - b.x;
  const dz = g.z - b.z;
  const d = Math.hypot(dx, dz);
  if (d < EPSILON) return { vx: 0, vz: 0 };
  const speed = g.speed * Math.min(1, d / arriveDist);
  return { vx: (dx / d) * speed, vz: (dz / d) * speed };
}

/** Pure: push away from people who are too close (personal space), stronger the closer they are. */
export function separation(
  b: Body,
  others: Iterable<Body>,
  space: number,
): { x: number; z: number } {
  let px = 0;
  let pz = 0;
  for (const o of others) {
    if (o === b) continue;
    const dx = b.x - o.x;
    const dz = b.z - o.z;
    const d = Math.hypot(dx, dz);
    const reach = b.radius + o.radius + space;
    if (d >= reach) continue;
    const away = d < EPSILON ? { x: 1, z: 0 } : { x: dx / d, z: dz / d };
    const w = (reach - d) / reach;
    px += away.x * w;
    pz += away.z * w;
  }
  return { x: px, z: pz };
}

/** Pure: push away from walls, trees and stalls that are close. */
export function obstaclePush(
  b: Body,
  boxes: readonly Aabb[],
  space: number,
): { x: number; z: number } {
  let px = 0;
  let pz = 0;
  for (const box of boxes) {
    let cx: number;
    let cz: number;
    if (box.round) {
      const ox = (box.minX + box.maxX) / 2;
      const oz = (box.minZ + box.maxZ) / 2;
      const r = (box.maxX - box.minX) / 2;
      const d = Math.hypot(b.x - ox, b.z - oz) || EPSILON;
      cx = ox + ((b.x - ox) / d) * r;
      cz = oz + ((b.z - oz) / d) * r;
    } else {
      cx = Math.max(box.minX, Math.min(b.x, box.maxX));
      cz = Math.max(box.minZ, Math.min(b.z, box.maxZ));
    }
    const dx = b.x - cx;
    const dz = b.z - cz;
    const d = Math.hypot(dx, dz);
    const reach = b.radius + space;
    if (d >= reach || d < EPSILON) continue;
    const w = (reach - d) / reach;
    px += (dx / d) * w;
    pz += (dz / d) * w;
  }
  return { x: px, z: pz };
}

/**
 * One steering step: head for the goal, drift away from neighbours and obstacles, change velocity
 * only as fast as `accel` allows, then move and turn smoothly toward the direction of travel.
 */
export function steerBody(
  b: Body,
  goal: Goal | null,
  others: Iterable<Body>,
  boxes: readonly Aabb[],
  cfg: SteerCfg,
  dt: number,
): void {
  const want = goal ? seek(b, goal, cfg.arriveDist) : { vx: 0, vz: 0 };
  const base = goal ? goal.speed : 1;
  const sep = separation(b, others, cfg.space);
  const wall = obstaclePush(b, boxes, cfg.space);
  let tx = want.vx + (sep.x + wall.x) * cfg.avoidGain * base;
  let tz = want.vz + (sep.z + wall.z) * cfg.avoidGain * base;
  const cap = Math.max(base, 0.5) * 1.3;
  const mag = Math.hypot(tx, tz);
  if (mag > cap) {
    tx = (tx / mag) * cap;
    tz = (tz / mag) * cap;
  }
  let dvx = tx - b.vx;
  let dvz = tz - b.vz;
  const dv = Math.hypot(dvx, dvz);
  const max = cfg.accel * dt;
  if (dv > max) {
    dvx = (dvx / dv) * max;
    dvz = (dvz / dv) * max;
  }
  b.vx += dvx;
  b.vz += dvz;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  if (Math.hypot(b.vx, b.vz) > MOVING)
    b.h = turnToward(b.h, Math.atan2(b.vx, b.vz), cfg.turnRate * dt);
}

/** Pure: stop bodies overlapping by moving each apart by half the overlap. Returns how many pairs touched. */
export function resolveOverlaps(bodies: readonly Body[]): number {
  let touched = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i] as Body;
    for (let j = i + 1; j < bodies.length; j++) {
      const c = bodies[j] as Body;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const min = a.radius + c.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || EPSILON;
      const push = (min - d) / 2;
      const nx = d < 1e-4 ? 1 : dx / d;
      const nz = d < 1e-4 ? 0 : dz / d;
      a.x -= nx * push;
      a.z -= nz * push;
      c.x += nx * push;
      c.z += nz * push;
      touched++;
    }
  }
  return touched;
}
