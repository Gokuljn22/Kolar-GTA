import type { EventBus } from '../core/EventBus';
import type { CarSample, GameEvents } from '../core/missionTypes';
import type { HeatDef, PoliceDef } from '../core/policeTypes';
import type { Aabb } from '../core/townTypes';
import type { Obstacle } from '../core/trafficTypes';
import type { DriveInput, VehicleDef } from '../core/vehicleTypes';
import { rotatedHalf } from './Fleet';
import { aheadGap, speedInput, steerToward } from './police/ai';
import { bfs, laneWaypoint, nearestNode, nodeCount, nodePos, type RoadGraph } from './roads/graph';
import { targetSpeed } from './traffic/following';
import { VehicleSystem } from './VehicleSystem';

export interface PoliceCar {
  readonly system: VehicleSystem;
  readonly obstacle: Obstacle;
  readonly box: Aabb;
  chasing: boolean;
  /** Seconds, increases forever: lights flash from it. */
  clock: number;
  /** Nodes of the current route and the index of the one being driven to. */
  path: number[];
  leg: number;
  repath: number;
  stuck: number;
  reversing: number;
  ramCooldown: number;
}

export interface PoliceContext {
  player: CarSample;
  heat: number;
  /** Boxes of traffic and cows. */
  dynamic: readonly Aabb[];
  /** The player's vehicle, which police cars bump into. */
  playerBox: Aabb | null;
  /** Everything a patrol car must not drive into. */
  obstacles: readonly Obstacle[];
}

/** Police cars: patrol the lanes, and when there is heat the nearest ones chase the player. */
export class PoliceSystem {
  readonly cars: PoliceCar[] = [];
  private readonly graph: RoadGraph;
  private readonly scratch: Aabb[] = [];

  constructor(
    private readonly def: PoliceDef,
    private readonly vehicle: VehicleDef,
    private readonly heatDef: Pick<HeatDef, 'chasers'>,
    lines: readonly number[],
    private readonly bus: EventBus<GameEvents>,
    private readonly statics: readonly Aabb[],
    private readonly rng: () => number,
    avoid: { x: number; z: number },
  ) {
    this.graph = { lines };
    for (let i = 0; i < def.count; i++) this.spawn(avoid);
  }

  /** Distance (m) to the nearest police car, or Infinity. */
  nearestDistance(x: number, z: number): number {
    let best = Infinity;
    for (const c of this.cars) {
      const p = c.system.current();
      best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    }
    return best;
  }

  /** Distance (m) to the nearest chasing car (for the siren), or null. */
  nearestChaser(x: number, z: number): number | null {
    let best: number | null = null;
    for (const c of this.cars) {
      if (!c.chasing) continue;
      const p = c.system.current();
      const d = Math.hypot(p.x - x, p.z - z);
      if (best === null || d < best) best = d;
    }
    return best;
  }

  update(dt: number, ctx: PoliceContext): void {
    this.assignChasers(ctx);
    for (const car of this.cars) {
      car.clock += dt;
      car.ramCooldown = Math.max(0, car.ramCooldown - dt);
      const input = this.drive(car, dt, ctx);
      car.system.update(dt, input, this.statics);
      car.system.collide(this.othersOf(car, ctx));
      this.refresh(car);
      this.checkRam(car, ctx.player);
    }
  }

  dispose(): void {
    this.cars.forEach((c) => c.system.dispose());
    this.cars.length = 0;
  }

  private assignChasers(ctx: PoliceContext): void {
    const want = this.heatDef.chasers[ctx.heat] ?? 0;
    const ranked = [...this.cars].sort(
      (a, b) => this.distanceTo(a, ctx.player) - this.distanceTo(b, ctx.player),
    );
    ranked.forEach((car, i) => this.setChasing(car, i < want));
  }

  private setChasing(car: PoliceCar, chasing: boolean): void {
    if (car.chasing === chasing) return;
    car.chasing = chasing;
    car.repath = 0;
    car.stuck = 0;
    car.reversing = 0;
    if (!chasing) this.startPatrol(car);
  }

  private distanceTo(car: PoliceCar, p: CarSample): number {
    const c = car.system.current();
    return Math.hypot(c.x - p.x, c.z - p.z);
  }

  /** Decide steering and pedals for this step. */
  private drive(car: PoliceCar, dt: number, ctx: PoliceContext): DriveInput {
    const d = this.def;
    const pose = car.system.current();
    const target = car.chasing ? this.chaseTarget(car, dt, ctx.player) : this.patrolTarget(car);
    let steer = steerToward(pose.h, pose.x, pose.z, target.x, target.z, d.steerGain);

    let want = car.chasing
      ? Math.min(d.chaseSpeed, Math.max(d.minChaseSpeed, target.dist * d.approachGain))
      : this.patrolSpeed(car, pose, ctx);

    if (car.reversing > 0) {
      car.reversing -= dt;
      return { steer: -steer, thr: false, brk: true, hb: false };
    }
    car.stuck = want > d.stuck.wantSpeed && pose.speed < d.stuck.minSpeed ? car.stuck + dt : 0;
    if (car.stuck > d.stuck.seconds) {
      car.stuck = 0;
      car.reversing = d.stuck.reverse;
    }
    if (Math.abs(steer) > 0.9) want = Math.min(want, d.patrolSpeed);
    steer = Math.max(-1, Math.min(1, steer));
    return { steer, ...speedInput(pose.speed, want), hb: false };
  }

  private patrolSpeed(
    car: PoliceCar,
    pose: { x: number; z: number; h: number },
    ctx: PoliceContext,
  ): number {
    const d = this.def;
    const half = this.vehicle.size;
    const gap = aheadGap(
      pose.x,
      pose.z,
      pose.h,
      half.length / 2,
      half.width / 2,
      ctx.obstacles,
      d.lookAhead,
      d.aheadMargin,
      car.obstacle,
    );
    return gap === null ? d.patrolSpeed : targetSpeed(gap, d.patrolSpeed, d);
  }

  private chaseTarget(
    car: PoliceCar,
    dt: number,
    player: CarSample,
  ): { x: number; z: number; dist: number } {
    const pose = car.system.current();
    const dist = Math.hypot(player.x - pose.x, player.z - pose.z);
    if (dist < this.def.straightRange) return { x: player.x, z: player.z, dist };
    car.repath -= dt;
    if (car.repath <= 0 || car.path.length === 0) {
      car.repath = this.def.repathSeconds;
      car.path = bfs(
        this.graph,
        nearestNode(this.graph, pose.x, pose.z),
        nearestNode(this.graph, player.x, player.z),
      );
      car.leg = 0;
    }
    // Head for the first junction on the route that is still ahead of the car.
    const first = nodePos(this.graph, car.path[0] as number);
    const ahead =
      (first.x - pose.x) * Math.sin(pose.h) + (first.z - pose.z) * Math.cos(pose.h) > 0 &&
      Math.hypot(first.x - pose.x, first.z - pose.z) > this.def.reach;
    const next = car.path[ahead ? 0 : 1] ?? car.path[0];
    const node = nodePos(this.graph, next as number);
    return { ...node, dist };
  }

  private patrolTarget(car: PoliceCar): { x: number; z: number; dist: number } {
    const pose = car.system.current();
    let wp = this.waypoint(car);
    if (Math.hypot(wp.x - pose.x, wp.z - pose.z) < this.def.reach) {
      car.leg++;
      if (car.leg >= car.path.length) this.planFrom(car, car.path[car.path.length - 1] as number);
      wp = this.waypoint(car);
    }
    return { ...wp, dist: 0 };
  }

  private waypoint(car: PoliceCar): { x: number; z: number } {
    if (car.leg === 0) return nodePos(this.graph, car.path[0] as number);
    return laneWaypoint(
      this.graph,
      car.path[car.leg - 1] as number,
      car.path[car.leg] as number,
      this.def.laneOffset,
    );
  }

  private startPatrol(car: PoliceCar): void {
    const p = car.system.current();
    this.planFrom(car, nearestNode(this.graph, p.x, p.z));
    car.leg = 0;
  }

  /** A fresh random route starting at node `from`. */
  private planFrom(car: PoliceCar, from: number): void {
    const n = nodeCount(this.graph);
    let to = from;
    while (to === from) to = Math.floor(this.rng() * n);
    car.path = bfs(this.graph, from, to);
    car.leg = 1;
  }

  private othersOf(car: PoliceCar, ctx: PoliceContext): Aabb[] {
    this.scratch.length = 0;
    this.scratch.push(...ctx.dynamic);
    for (const o of this.cars) if (o !== car) this.scratch.push(o.box);
    if (ctx.playerBox) this.scratch.push(ctx.playerBox);
    return this.scratch;
  }

  private checkRam(car: PoliceCar, player: CarSample): void {
    const r = this.def.ram;
    if (car.ramCooldown > 0 || player.speed < r.minSpeed) return;
    if (this.distanceTo(car, player) > r.distance) return;
    car.ramCooldown = r.cooldown;
    this.bus.emit('police:rammed', { x: player.x, z: player.z });
  }

  private refresh(car: PoliceCar): void {
    const p = car.system.current();
    const half = rotatedHalf(this.vehicle.size, p.h);
    car.obstacle.x = p.x;
    car.obstacle.z = p.z;
    car.obstacle.halfX = half.halfX;
    car.obstacle.halfZ = half.halfZ;
    car.box.minX = p.x - half.halfX;
    car.box.maxX = p.x + half.halfX;
    car.box.minZ = p.z - half.halfZ;
    car.box.maxZ = p.z + half.halfZ;
  }

  private spawn(avoid: { x: number; z: number }): void {
    const n = nodeCount(this.graph);
    for (let attempt = 0; attempt < 50; attempt++) {
      const a = Math.floor(this.rng() * n);
      const options = bfs(this.graph, a, Math.floor(this.rng() * n));
      const b = options[1] ?? a;
      if (a === b) continue;
      const pa = nodePos(this.graph, a);
      const pb = nodePos(this.graph, b);
      const at = laneWaypoint(this.graph, a, b, this.def.laneOffset);
      const start = {
        x: (pa.x * 3 + pb.x * 1) / 4 + (at.x - pb.x),
        z: (pa.z * 3 + pb.z * 1) / 4 + (at.z - pb.z),
      };
      if (Math.hypot(start.x - avoid.x, start.z - avoid.z) < this.def.spawnClear) continue;
      const h = Math.atan2(pb.x - pa.x, pb.z - pa.z);
      const system = new VehicleSystem(this.vehicle.handling, this.vehicle.collision, {
        ...start,
        h,
      });
      const half = rotatedHalf(this.vehicle.size, h);
      this.cars.push({
        system,
        obstacle: { x: start.x, z: start.z, halfX: half.halfX, halfZ: half.halfZ, kind: 'vehicle' },
        box: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
        chasing: false,
        clock: this.rng() * 10,
        path: [a, b],
        leg: 1,
        repath: 0,
        stuck: 0,
        reversing: 0,
        ramCooldown: 0,
      });
      this.refresh(this.cars[this.cars.length - 1] as PoliceCar);
      return;
    }
  }
}
