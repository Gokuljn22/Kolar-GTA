import type { CarSample, MissionDef, MissionSnapshot } from '../core/missionTypes';
import { formatDistance, formatKmh, formatMoney, formatTime } from './format';

export interface HudModel {
  objective: string;
  distance: string;
  /** null when no timer is running. */
  timer: string | null;
  urgent: boolean;
  crates: number;
  capacity: number;
  money: string;
  kmh: number;
}

/** Pure: everything the HUD shows, derived from game state. */
export function buildHudModel(
  snap: MissionSnapshot,
  car: CarSample,
  money: number,
  def: Pick<MissionDef, 'crates' | 'timer'>,
): HudModel {
  const delivering = snap.phase === 'delivering';
  return {
    objective: delivering
      ? `Deliver ${snap.crates} crates to ${snap.target.name}`
      : `Load tomatoes at ${snap.target.name}`,
    distance: formatDistance(Math.hypot(snap.target.x - car.x, snap.target.z - car.z)),
    timer: delivering ? formatTime(snap.timeLeft) : null,
    urgent: delivering && snap.timeLeft < def.timer.urgentBelow,
    crates: snap.crates,
    capacity: def.crates,
    money: formatMoney(money),
    kmh: formatKmh(car.speed),
  };
}
