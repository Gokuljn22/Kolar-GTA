import type { CarSample, MissionDef, RingDef } from '../../core/missionTypes';

/** Time allowed for a delivery: Manhattan distance / speed + base seconds. */
export function timeLimit(from: RingDef, to: RingDef, timer: MissionDef['timer']): number {
  const manhattan = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
  return Math.ceil(manhattan / timer.speed + timer.base);
}

export function payout(
  crates: number,
  secondsLeft: number,
  pay: MissionDef['pay'],
  rain = false,
): number {
  const base = crates * pay.perCrate + Math.max(0, Math.floor(secondsLeft)) * pay.perSecond;
  return Math.round(base * (rain ? 1 + pay.rainBonus : 1));
}

export function inRing(car: CarSample, ring: RingDef): boolean {
  return Math.hypot(car.x - ring.x, car.z - ring.z) <= ring.radius;
}

export function canStopIn(car: CarSample, ring: RingDef, stopSpeed: number): boolean {
  return inRing(car, ring) && car.speed < stopSpeed;
}

/** Random drop, never the same one twice in a row (when there is a choice). */
export function pickDrop(
  drops: readonly RingDef[],
  lastId: string | null,
  rng: () => number,
): RingDef {
  const options = drops.length > 1 ? drops.filter((d) => d.id !== lastId) : drops;
  return options[Math.floor(rng() * options.length) % options.length] as RingDef;
}
