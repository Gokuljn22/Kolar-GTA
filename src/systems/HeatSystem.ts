import type { EventBus } from '../core/EventBus';
import type { CarSample, GameEvents } from '../core/missionTypes';
import type { HeatDef } from '../core/policeTypes';

/** Wanted level 0-5. Crimes raise it; escaping lowers it; being caught costs a fine. */
export class HeatSystem {
  heat = 0;
  private clearTimer = 0;
  private caughtTimer = 0;
  private readonly offs: (() => void)[];

  constructor(
    private readonly def: HeatDef,
    private readonly bus: EventBus<GameEvents>,
    private readonly policeDistance: (x: number, z: number) => number,
  ) {
    this.offs = [
      bus.on('ped:knocked', (e) => {
        const near = policeDistance(e.x, e.z) <= def.nearPolice;
        this.raise(near ? def.pedHitNearPolice : def.pedHit);
      }),
      bus.on('police:rammed', () => this.raise(def.ram)),
      bus.on('signal:redLightRun', (e) => {
        if (policeDistance(e.x, e.z) <= def.redLightPolice) this.raise(def.redLight);
      }),
    ];
  }

  get name(): string {
    return this.def.names[this.heat] ?? '';
  }

  /** `nearest` is the distance (m) to the closest police car. */
  update(dt: number, player: CarSample, nearest: number): void {
    if (this.heat === 0) {
      this.clearTimer = 0;
      this.caughtTimer = 0;
      return;
    }
    const d = this.def;
    this.clearTimer = nearest > d.decay.range ? this.clearTimer + dt : 0;
    if (this.clearTimer >= d.decay.seconds) {
      this.clearTimer = 0;
      this.set(this.heat - 1);
    }
    const held = nearest <= d.caught.range && player.speed < d.caught.maxSpeed;
    this.caughtTimer = held ? this.caughtTimer + dt : 0;
    if (this.caughtTimer >= d.caught.seconds) {
      this.bus.emit('police:caught', { fine: d.caught.finePerHeat * this.heat, heat: this.heat });
      this.caughtTimer = 0;
      this.set(0);
    }
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.heat = 0;
  }

  private raise(by: number): void {
    this.set(this.heat + by);
  }

  private set(value: number): void {
    const next = Math.max(0, Math.min(this.def.max, value));
    if (next === this.heat) return;
    this.heat = next;
    this.bus.emit('heat:changed', { heat: next, name: this.name });
  }
}
