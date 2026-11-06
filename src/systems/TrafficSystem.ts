import type { EventBus } from '../core/EventBus';
import { clamp } from '../core/math';
import type { CarSample, GameEvents } from '../core/missionTypes';
import type { Obstacle, TrafficDef, TrafficKindDef } from '../core/trafficTypes';
import type { SignalSystem } from './SignalSystem';
import { nearestAhead, targetSpeed } from './traffic/following';
import { laneToWorld, type Lane, type LaneSet } from './traffic/lanes';

export interface TrafficVehicle extends Obstacle {
  readonly kind: 'vehicle';
  readonly kindId: string;
  readonly bodyColor: string;
  readonly lane: Lane;
  readonly cruise: number;
  readonly spec: TrafficKindDef;
  h: number;
  s: number;
  speed: number;
  /** Seconds the player has been blocking this vehicle. */
  blocked: number;
  honkCooldown: number;
  stuck: number;
  ghost: number;
}

export interface AvoidPoint {
  x: number;
  z: number;
}

/** Pooled traffic: a fixed set of vehicles that follow lanes, keep distance and wrap at the ends. */
export class TrafficSystem {
  readonly vehicles: TrafficVehicle[] = [];
  private readonly all: Obstacle[] = [];
  private readonly playerObstacle: Obstacle;

  constructor(
    private readonly def: TrafficDef,
    lanes: LaneSet,
    private readonly bus: EventBus<GameEvents>,
    cows: readonly Obstacle[],
    avoid: readonly AvoidPoint[],
    private readonly rng: () => number,
    private readonly signals: SignalSystem | null = null,
  ) {
    const half = def.honk.playerHalf;
    this.playerObstacle = { x: 1e9, z: 1e9, halfX: half, halfZ: half, kind: 'player' };
    for (const spec of def.kinds) {
      const pool = spec.route === 'town' ? lanes.town : lanes.highway;
      for (let i = 0; i < spec.count; i++) this.spawn(spec, pool, cows, avoid);
    }
    this.all.push(...this.vehicles, ...cows, this.playerObstacle);
  }

  update(dt: number, player: CarSample): void {
    const f = this.def.follow;
    this.playerObstacle.x = player.x;
    this.playerObstacle.z = player.z;
    for (const v of this.vehicles) {
      const hit = nearestAhead(
        v.lane,
        v.s,
        v.spec.length / 2,
        v.spec.width / 2,
        this.all,
        v,
        f,
        v.ghost > 0,
      );
      const stop =
        this.signals?.stopGap(v.lane, v.s, v.spec.length / 2, v.speed, v.spec.decel) ?? null;
      const gap = Math.min(hit ? hit.gap : Infinity, stop ?? Infinity);
      const target = gap === Infinity ? v.cruise : targetSpeed(gap, v.cruise, f);
      v.speed += clamp(target - v.speed, -v.spec.decel * dt, v.spec.accel * dt);

      const stopped = v.speed < f.stoppedSpeed;
      v.blocked = hit?.kind === 'player' && stopped ? v.blocked + dt : 0;
      v.stuck = hit?.kind === 'vehicle' && stopped ? v.stuck + dt : 0;
      v.honkCooldown = Math.max(0, v.honkCooldown - dt);
      v.ghost = Math.max(0, v.ghost - dt);
      if (v.stuck > f.stuckSeconds) {
        v.ghost = f.ghostSeconds;
        v.stuck = 0;
      }
      if (v.blocked > this.def.honk.afterBlocked && v.honkCooldown === 0) {
        v.honkCooldown = this.def.honk.interval;
        this.bus.emit('horn:honked', { x: v.x, z: v.z, source: 'traffic' });
      }

      v.s += v.speed * dt;
      if (v.s >= v.lane.length) this.wrap(v);
      this.place(v);
    }
  }

  dispose(): void {
    this.vehicles.length = 0;
    this.all.length = 0;
  }

  /** Back to the lane start if it is clear, otherwise wait at the end. */
  private wrap(v: TrafficVehicle): void {
    const entry = this.def.follow.entryGap + v.spec.length;
    const busy = this.vehicles.some((o) => o !== v && o.lane === v.lane && o.s < entry);
    v.s = busy ? v.lane.length : 0;
    if (busy) v.speed = 0;
  }

  private place(v: TrafficVehicle): void {
    const p = laneToWorld(v.lane, v.s);
    v.x = p.x;
    v.z = p.z;
  }

  private spawn(
    spec: TrafficKindDef,
    lanes: readonly Lane[],
    cows: readonly Obstacle[],
    avoid: readonly AvoidPoint[],
  ): void {
    const f = this.def.follow;
    const alongX = (lane: Lane): boolean => lane.axis === 'x';
    for (let attempt = 0; attempt < 60; attempt++) {
      const lane = lanes[Math.floor(this.rng() * lanes.length)] as Lane;
      const s = this.rng() * lane.length;
      const pos = laneToWorld(lane, s);
      const halfX = (alongX(lane) ? spec.length : spec.width) / 2;
      const halfZ = (alongX(lane) ? spec.width : spec.length) / 2;
      const gap = f.spawnGap;
      const clashes = [...this.vehicles, ...cows].some(
        (o) =>
          Math.abs(o.x - pos.x) < o.halfX + halfX + gap &&
          Math.abs(o.z - pos.z) < o.halfZ + halfZ + gap,
      );
      const nearAvoid = avoid.some((a) => Math.hypot(a.x - pos.x, a.z - pos.z) < f.avoidRadius);
      if (clashes || nearAvoid) continue;
      const [lo = 1, hi = 1] = spec.cruise;
      const cruise = lo + this.rng() * (hi - lo);
      this.vehicles.push({
        kind: 'vehicle',
        kindId: spec.id,
        bodyColor: spec.bodyColors[Math.floor(this.rng() * spec.bodyColors.length)] as string,
        lane,
        cruise,
        spec,
        x: pos.x,
        z: pos.z,
        halfX,
        halfZ,
        h: lane.heading,
        s,
        speed: cruise,
        blocked: 0,
        honkCooldown: 0,
        stuck: 0,
        ghost: 0,
      });
      return;
    }
  }

  get length(): number {
    return this.vehicles.length;
  }
}
