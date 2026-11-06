import type { EventBus } from '../core/EventBus';
import { bearing } from '../core/math';
import type { CarSample, GameEvents } from '../core/missionTypes';
import type { Aabb } from '../core/townTypes';
import type { CowDef, CowSpot, Obstacle } from '../core/trafficTypes';
import { fleeTarget } from './traffic/cowRules';

export interface Cow extends Obstacle {
  readonly kind: 'cow';
  readonly spot: CowSpot;
  readonly bodyColor: string;
  h: number;
  tx: number;
  tz: number;
  walking: boolean;
  /** Seconds standing still away from home. */
  awayIdle: number;
}

/** Cows stand on the roads; a player honk makes nearby ones walk off sideways. */
export class CowSystem {
  readonly cows: Cow[] = [];
  private readonly off: () => void;

  constructor(
    private readonly def: CowDef,
    bus: EventBus<GameEvents>,
    private readonly statics: readonly Aabb[],
    rng: () => number,
  ) {
    for (const spot of def.spots) {
      this.cows.push({
        kind: 'cow',
        spot,
        bodyColor: def.bodyColors[Math.floor(rng() * def.bodyColors.length)] as string,
        x: spot.x,
        z: spot.z,
        halfX: def.halfSize,
        halfZ: def.halfSize,
        h: spot.axis === 'x' ? Math.PI / 2 : 0,
        tx: spot.x,
        tz: spot.z,
        walking: false,
        awayIdle: 0,
      });
    }
    this.off = bus.on('horn:honked', (e) => {
      if (e.source === 'player') this.honk(e.x, e.z);
    });
  }

  honk(px: number, pz: number): void {
    for (const c of this.cows) {
      if (Math.hypot(c.x - px, c.z - pz) > this.def.hornRange) continue;
      const target = fleeTarget(c.spot, c.x, c.z, px, pz, this.def, this.statics);
      if (!target) continue;
      c.tx = target.x;
      c.tz = target.z;
      c.walking = true;
      c.awayIdle = 0;
    }
  }

  update(dt: number, player: CarSample): void {
    for (const c of this.cows) {
      if (c.walking) this.walk(c, dt);
      else if (c.x !== c.spot.x || c.z !== c.spot.z) this.maybeReturn(c, dt, player);
    }
  }

  dispose(): void {
    this.off();
    this.cows.length = 0;
  }

  private walk(c: Cow, dt: number): void {
    const dx = c.tx - c.x;
    const dz = c.tz - c.z;
    const dist = Math.hypot(dx, dz);
    const step = this.def.speed * dt;
    if (dist <= step) {
      c.x = c.tx;
      c.z = c.tz;
      c.walking = false;
      return;
    }
    c.x += (dx / dist) * step;
    c.z += (dz / dist) * step;
    c.h = bearing(dx, dz);
  }

  private maybeReturn(c: Cow, dt: number, player: CarSample): void {
    c.awayIdle += dt;
    const far = Math.hypot(c.x - player.x, c.z - player.z) > this.def.returnMinPlayerDist;
    if (c.awayIdle < this.def.returnAfter || !far) return;
    c.tx = c.spot.x;
    c.tz = c.spot.z;
    c.walking = true;
  }
}
