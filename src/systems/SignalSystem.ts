import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/missionTypes';
import type { Light, SignalDef } from '../core/signalTypes';
import { phaseAt, redLeft } from './signals/cycle';
import type { Lane } from './traffic/lanes';

export interface Junction {
  x: number;
  z: number;
  offset: number;
}

/** Junction positions in a fixed order: x line by x line, then z (matches SignalPole.junction). */
export function junctionsOf(def: Pick<SignalDef, 'lines' | 'offsets'>): Junction[] {
  const list: Junction[] = [];
  for (const x of def.lines) {
    for (const z of def.lines) {
      list.push({ x, z, offset: def.offsets[list.length] ?? 0 });
    }
  }
  return list;
}

/** Traffic signals at the inner junctions: lights, stop lines and red-light running. */
export class SignalSystem {
  readonly junctions: Junction[];
  private time = 0;
  private readonly cooldown = new Map<number, number>();

  constructor(
    private readonly def: SignalDef,
    private readonly bus: EventBus<GameEvents>,
  ) {
    this.junctions = junctionsOf(def);
  }

  update(dt: number): void {
    this.time += dt;
    for (const [j, t] of this.cooldown) {
      if (t - dt <= 0) this.cooldown.delete(j);
      else this.cooldown.set(j, t - dt);
    }
  }

  /** Light for traffic travelling along `axis` through junction `index`. */
  light(index: number, axis: 'x' | 'z'): Light {
    const j = this.junctions[index];
    if (!j) return 'green';
    return phaseAt(this.def.cycle, this.time, j.offset)[axis];
  }

  /** Seconds of red left for traffic along `axis` at a junction (0 if it is not red). */
  redLeft(index: number, axis: 'x' | 'z'): number {
    const j = this.junctions[index];
    return j ? redLeft(this.def.cycle, this.time, j.offset, axis) : 0;
  }

  /**
   * Distance (m) from a vehicle's front to the stop line of the next signal it must obey,
   * or null if it may go. Yellow is obeyed unless the vehicle is very close or cannot stop.
   */
  stopGap(lane: Lane, s: number, halfLen: number, speed: number, decel: number): number | null {
    const d = this.def;
    const front = s + halfLen;
    let best: number | null = null;
    this.junctions.forEach((j, index) => {
      const across = lane.axis === 'x' ? j.z : j.x;
      // Lanes sit a few metres off their road's centre line.
      if (Math.abs(lane.fixed - across) > d.stopDistance / 2) return;
      const along = lane.axis === 'x' ? j.x : j.z;
      const line = (along - lane.from) * lane.dir - d.stopDistance;
      const toLine = line - front;
      if (toLine < -0.5 || toLine > d.lookAhead) return;
      const light = this.light(index, lane.axis);
      if (light === 'green') return;
      if (light === 'yellow' && (toLine < d.yellowGo || (speed * speed) / (2 * decel) > toLine))
        return;
      if (best === null || toLine < best) best = toLine;
    });
    return best;
  }

  /**
   * Call every step with the player's last and new position. Emits 'signal:redLightRun'
   * when they enter a junction box against a red light.
   */
  watchRunner(px: number, pz: number, x: number, z: number, heading: number): void {
    const half = this.def.boxHalf;
    const axis = Math.abs(Math.sin(heading)) > Math.abs(Math.cos(heading)) ? 'x' : 'z';
    this.junctions.forEach((j, index) => {
      const was = Math.abs(px - j.x) < half && Math.abs(pz - j.z) < half;
      const now = Math.abs(x - j.x) < half && Math.abs(z - j.z) < half;
      if (was || !now || this.cooldown.has(index)) return;
      if (this.light(index, axis) !== 'red') return;
      this.cooldown.set(index, this.def.runCooldown);
      this.bus.emit('signal:redLightRun', { x, z });
    });
  }

  dispose(): void {
    this.cooldown.clear();
  }
}
