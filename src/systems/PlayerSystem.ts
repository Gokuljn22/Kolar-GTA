import type { CharacterDef } from '../core/characterTypes';
import type { EventBus } from '../core/EventBus';
import type { CarSample, GameEvents } from '../core/missionTypes';
import type { Aabb } from '../core/townTypes';
import { circleVsAabb } from './collision';
import type { Fleet, FleetItem } from './Fleet';
import type { FootSystem } from './FootSystem';

export type PlayerMode = 'driving' | 'walking';

interface Nearby {
  item: FleetItem;
  index: number;
}

/** Who the player is: driving a fleet vehicle, or walking. F switches. */
export class PlayerSystem {
  mode: PlayerMode = 'driving';
  /** Index of the vehicle being driven (or the last one driven). */
  active: number;

  constructor(
    private readonly fleet: Fleet,
    private readonly foot: FootSystem,
    private readonly def: CharacterDef,
    private readonly bus: EventBus<GameEvents>,
    private readonly statics: readonly Aabb[],
    firstVehicle: string,
  ) {
    this.active = Math.max(0, fleet.indexOf(firstVehicle));
  }

  activeItem(): FleetItem | null {
    return this.mode === 'driving' ? (this.fleet.items[this.active] ?? null) : null;
  }

  /** Position and speed of the player, whatever they are riding. */
  sample(): CarSample {
    const it = this.activeItem();
    if (it) return it.system.current();
    return { x: this.foot.x, z: this.foot.z, speed: this.foot.speed };
  }

  /** Which way the player faces (vehicle heading, or facing on foot). */
  heading(): number {
    const it = this.activeItem();
    return it ? it.system.current().h : this.foot.h;
  }

  /** F pressed: get out when slow enough, or get into the nearest vehicle. */
  toggle(): void {
    if (this.mode === 'driving') this.getOut();
    else this.getIn();
  }

  /** Text for the HUD hint, or null. */
  prompt(): string | null {
    if (this.mode === 'walking') {
      const near = this.nearest();
      return near ? `Press F to get on the ${near.item.def.name}` : null;
    }
    const it = this.activeItem();
    return it && it.system.current().speed < this.def.exitMaxSpeed ? 'Press F to get out' : null;
  }

  /** Back in the given vehicle (used by "Back to market"). */
  reset(vehicleId: string): void {
    this.active = Math.max(0, this.fleet.indexOf(vehicleId));
    this.mode = 'driving';
    this.emitMode();
  }

  dispose(): void {
    this.mode = 'driving';
  }

  private getOut(): void {
    const it = this.activeItem();
    if (!it) return;
    const pose = it.system.current();
    if (pose.speed >= this.def.exitMaxSpeed) {
      this.bus.emit('player:hint', { text: 'Slow down to get out' });
      return;
    }
    const d = it.def.exitOffset;
    const right = { x: -Math.cos(pose.h), z: Math.sin(pose.h) };
    for (const side of [1, -1]) {
      const x = pose.x + right.x * d * side;
      const z = pose.z + right.z * d * side;
      if (!this.blocked(x, z, this.active)) {
        this.foot.place({ x, z, h: pose.h });
        this.mode = 'walking';
        this.emitMode();
        return;
      }
    }
    this.bus.emit('player:hint', { text: 'No room to get out' });
  }

  private getIn(): void {
    const near = this.nearest();
    if (!near) return;
    this.active = near.index;
    this.mode = 'driving';
    this.emitMode();
  }

  private nearest(): Nearby | null {
    let best: Nearby | null = null;
    let bestDist = this.def.enterRange;
    this.fleet.items.forEach((item, index) => {
      const p = item.system.current();
      const dist = Math.hypot(p.x - this.foot.x, p.z - this.foot.z);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { item, index };
      }
    });
    return best;
  }

  private blocked(x: number, z: number, ignore: number): boolean {
    const r = this.def.radius;
    return (
      this.statics.some((b) => circleVsAabb(x, z, r, b) !== null) ||
      this.fleet.boxes.some((b, i) => i !== ignore && circleVsAabb(x, z, r, b) !== null)
    );
  }

  private emitMode(): void {
    this.bus.emit('player:mode', {
      mode: this.mode,
      vehicle: this.fleet.items[this.active]?.id ?? null,
    });
  }
}
