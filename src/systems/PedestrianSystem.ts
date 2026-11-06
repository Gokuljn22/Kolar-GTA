import type { EventBus } from '../core/EventBus';
import { clamp, turnToward } from '../core/math';
import type { GameEvents } from '../core/missionTypes';
import type { AnimState, PersonFrame, PersonSpec } from '../core/humanoidTypes';
import type { PeopleDef } from '../core/peopleDefTypes';
import type { PedDef, PedState } from '../core/pedTypes';
import type { Aabb } from '../core/townTypes';
import type { Obstacle } from '../core/trafficTypes';
import { pushOutCircle } from './collision';
import { CollisionGrid } from './collisionGrid';
import { loopPoint, makeLoop, nearestOnLoop, type Loop } from './ped/loop';
import { bodyRadius, makePerson, speedFactor } from './people/person';
import { awayFrom, dodgeDirection, isHeadingAt, type Threat } from './ped/threats';

export interface Ped extends Obstacle {
  readonly kind: 'pedestrian';
  readonly loop: Loop;
  readonly dir: 1 | -1;
  readonly walkSpeed: number;
  /** How this person looks (age, build, clothes). Behaviour never touches meshes. */
  readonly spec: PersonSpec;
  /** Body radius (m): smaller for children, wider for heavy builds. */
  readonly radius: number;
  /** What the renderer should play. */
  anim: AnimState;
  state: PedState;
  /** Facing (0 = +z). */
  h: number;
  /** Seconds left in Idle/Flee, or time spent in Down. */
  timer: number;
  /** Current speed, for the walking animation. */
  speed: number;
  /** 0 = standing, 1 = lying flat. */
  fall: number;
  vx: number;
  vz: number;
  fleeX: number;
  fleeZ: number;
}

/** Above this ground speed (m/s) a person is running rather than walking. */
const RUN_ABOVE = 2.8;

/** Cell size (m) of the collider lookup grid. */
const GRID_CELL = 16;

/** The player's vehicle as seen by pedestrians: circles along its heading. */
export interface Hitter {
  x: number;
  z: number;
  h: number;
  speed: number;
  radius: number;
  offsets: readonly number[];
}

export interface PedContext {
  hitter: Hitter | null;
  /** Fast things pedestrians dodge (traffic and the player's vehicle). */
  threats: readonly Threat[];
  /** The player on foot, who gently pushes people aside. */
  foot: { x: number; z: number; radius: number } | null;
}

/** Pedestrians walking sidewalk loops: Walk, Idle, Flee, Down. */
export class PedestrianSystem {
  readonly peds: Ped[] = [];
  private readonly horns: { x: number; z: number }[] = [];
  private readonly off: () => void;
  private readonly grid: CollisionGrid;

  constructor(
    private readonly def: PedDef,
    blocks: readonly { x: number; z: number }[],
    private readonly bus: EventBus<GameEvents>,
    statics: readonly Aabb[],
    private readonly rng: () => number,
    people: PeopleDef,
  ) {
    const between = (r: readonly number[]): number =>
      (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));
    this.grid = new CollisionGrid(statics, GRID_CELL);
    for (let i = 0; i < def.count; i++) {
      const block = blocks[i % blocks.length] as { x: number; z: number };
      const loop = makeLoop(block.x, block.z, def.loopHalf);
      const at = loopPoint(loop, rng() * loop.length);
      const spec = makePerson(rng, people);
      const radius = bodyRadius(spec, people.radius);
      this.peds.push({
        kind: 'pedestrian',
        loop,
        dir: rng() < 0.5 ? 1 : -1,
        walkSpeed: between(def.speed) * speedFactor(spec, people),
        spec,
        radius,
        anim: 'walk',
        state: 'walk',
        x: at.x,
        z: at.z,
        halfX: radius,
        halfZ: radius,
        h: rng() * Math.PI * 2,
        timer: 0,
        speed: 0,
        fall: 0,
        vx: 0,
        vz: 0,
        fleeX: 0,
        fleeZ: 0,
      });
    }
    this.off = bus.on('horn:honked', (e) => this.horns.push({ x: e.x, z: e.z }));
  }

  update(dt: number, ctx: PedContext): void {
    const horns = this.horns.splice(0);
    for (const p of this.peds) {
      if (p.state === 'down') this.lie(p, dt);
      else {
        if (!(ctx.hitter && this.tryKnock(p, ctx.hitter))) this.tryFlee(p, ctx.threats, horns);
        this.move(p, dt);
        this.softPush(p, ctx);
      }
      p.anim = this.animFor(p);
      pushOutCircle(p, p.radius, [this.grid.near(p.x, p.z, p.radius)]);
    }
  }

  /** One frame per person for the renderer (reused array). */
  frames(): PersonFrame[] {
    return this.peds.map((p) => ({
      x: p.x,
      z: p.z,
      heading: p.h,
      state: p.anim,
      speed: p.speed,
      lookYaw: 0,
      detail: 2 as const,
    }));
  }

  private animFor(p: Ped): AnimState {
    if (p.state === 'down') {
      const k = this.def.knock;
      return p.timer < k.fallTime + k.lieTime ? 'fall' : 'getup';
    }
    if (p.state === 'idle') return 'idle';
    if (p.state === 'flee') return 'run';
    return p.speed > RUN_ABOVE ? 'run' : 'walk';
  }

  dispose(): void {
    this.off();
    this.peds.length = 0;
    this.horns.length = 0;
  }

  private between(r: readonly number[]): number {
    return (r[0] ?? 0) + this.rng() * ((r[1] ?? 0) - (r[0] ?? 0));
  }

  private tryKnock(p: Ped, h: Hitter): boolean {
    if (h.speed <= this.def.knock.speed) return false;
    const reach = h.radius + p.radius;
    const hit = h.offsets.some(
      (o) => Math.hypot(p.x - (h.x + Math.sin(h.h) * o), p.z - (h.z + Math.cos(h.h) * o)) < reach,
    );
    if (!hit) return false;
    p.state = 'down';
    p.timer = 0;
    p.speed = 0;
    p.vx = Math.sin(h.h) * this.def.knock.slide;
    p.vz = Math.cos(h.h) * this.def.knock.slide;
    this.bus.emit('ped:knocked', { x: p.x, z: p.z, speed: h.speed });
    return true;
  }

  private tryFlee(
    p: Ped,
    threats: readonly Threat[],
    horns: readonly { x: number; z: number }[],
  ): void {
    if (p.state === 'flee') return;
    const f = this.def.flee;
    for (const t of threats) {
      if (!isHeadingAt(t, p.x, p.z, f.vehicleRange, f.vehicleSpeed, f.headingCos)) continue;
      const d = dodgeDirection(t, p.x, p.z);
      this.startFlee(p, d.x, d.z);
      return;
    }
    for (const horn of horns) {
      if (Math.hypot(p.x - horn.x, p.z - horn.z) > f.hornRange) continue;
      const d = awayFrom(horn.x, horn.z, p.x, p.z);
      this.startFlee(p, d.x, d.z);
      return;
    }
  }

  private startFlee(p: Ped, dx: number, dz: number): void {
    p.state = 'flee';
    p.timer = this.between(this.def.flee.time);
    p.fleeX = dx;
    p.fleeZ = dz;
  }

  private move(p: Ped, dt: number): void {
    const d = this.def;
    if (p.state === 'idle') {
      p.speed = 0;
      p.timer -= dt;
      if (p.timer <= 0) p.state = 'walk';
      return;
    }
    if (p.state === 'flee') {
      p.speed = d.runSpeed;
      p.x += p.fleeX * d.runSpeed * dt;
      p.z += p.fleeZ * d.runSpeed * dt;
      p.h = turnToward(p.h, Math.atan2(p.fleeX, p.fleeZ), d.turnRate * dt);
      p.timer -= dt;
      if (p.timer <= 0) p.state = 'walk';
      return;
    }
    // Walk: head for a point a little further along the sidewalk, nearest to where we are.
    const s = nearestOnLoop(p.loop, p.x, p.z);
    const target = loopPoint(p.loop, s + p.dir * d.lookAhead);
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    p.speed = p.walkSpeed;
    p.x += (dx / len) * p.walkSpeed * dt;
    p.z += (dz / len) * p.walkSpeed * dt;
    p.h = turnToward(p.h, Math.atan2(dx, dz), d.turnRate * dt);
    if (this.rng() < d.idle.chancePerSecond * dt) {
      p.state = 'idle';
      p.timer = this.between(d.idle.time);
    }
  }

  /** Knocked over: fall, slide, lie, get up, then Walk brings them back to the path. */
  private lie(p: Ped, dt: number): void {
    const k = this.def.knock;
    p.timer += dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const decay = Math.exp(-k.slideDecay * dt);
    p.vx *= decay;
    p.vz *= decay;
    const lieEnd = k.fallTime + k.lieTime;
    if (p.timer < k.fallTime) p.fall = p.timer / k.fallTime;
    else if (p.timer < lieEnd) p.fall = 1;
    else if (p.timer < lieEnd + k.riseTime) p.fall = 1 - (p.timer - lieEnd) / k.riseTime;
    else {
      p.fall = 0;
      p.state = 'walk';
      p.vx = p.vz = 0;
    }
    p.fall = clamp(p.fall, 0, 1);
    p.speed = 0;
  }

  /** People on foot and slow vehicles nudge pedestrians aside instead of knocking them down. */
  private softPush(p: Ped, ctx: PedContext): void {
    if (ctx.foot) this.pushFrom(p, ctx.foot.x, ctx.foot.z, ctx.foot.radius);
    const h = ctx.hitter;
    if (!h) return;
    for (const o of h.offsets) {
      this.pushFrom(p, h.x + Math.sin(h.h) * o, h.z + Math.cos(h.h) * o, h.radius);
    }
  }

  private pushFrom(p: Ped, cx: number, cz: number, radius: number): void {
    const min = radius + p.radius;
    const dist = Math.hypot(p.x - cx, p.z - cz);
    if (dist >= min) return;
    const away = awayFrom(cx, cz, p.x, p.z);
    const move = (min - dist) * this.def.pushFactor;
    p.x += away.x * move;
    p.z += away.z * move;
  }
}
