import type { EventBus } from '../core/EventBus';
import { turnToward } from '../core/math';
import { mulberry32 } from '../core/rng';
import type { AnimState, PersonFrame } from '../core/humanoidTypes';
import type { GameEvents } from '../core/missionTypes';
import type { PedDef } from '../core/pedTypes';
import type { PeopleDef } from '../core/peopleDefTypes';
import type { RoleName, RolesDef } from '../core/rolesTypes';
import type { SignalDef } from '../core/signalTypes';
import type { TownDef, TownLayout } from '../core/townTypes';
import { pushOutCircle } from './collision';
import { CollisionGrid } from './collisionGrid';
import type { Agent, BtCtx, PeopleWorld } from './people/agent';
import { standIntent } from './people/agent';
import { PedNav } from './people/nav';
import { bodyRadius, makePerson, speedFactor } from './people/person';
import { PoiSet } from './people/pois';
import { entryAt } from './people/schedule';
import { steerBody, type Body, type SteerCfg } from './people/steering';
import { buildTree } from './people/trees';
import { loopPoint } from './ped/loop';
import { awayFrom, dodgeDirection, isHeadingAt, type Threat } from './ped/threats';
import { housedBlocks, blockCenters } from './town/layout';
import { junctionsOf } from './SignalSystem';

/** The player's vehicle as seen by people: circles along its heading. */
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
  /** Fast things people dodge (traffic and the player's vehicle). */
  threats: readonly Threat[];
  /** The player on foot, who gently pushes people aside. */
  foot: { x: number; z: number; radius: number } | null;
  /** Game hour (0..24) and the player's position (on foot or in a vehicle). */
  hour: number;
  player: { x: number; z: number };
}

export interface PeopleConfig {
  roles: RolesDef;
  ped: PedDef;
  people: PeopleDef;
  town: TownDef;
  layout: TownLayout;
  signals: SignalDef;
}

/** Above this ground speed (m/s) a person is running rather than walking. */
const RUN_ABOVE = 2.8;
/** Moving slower than this (m/s) counts as standing still. */
const STILL = 0.15;
/** Inactive people are parked here, far off the map, so nothing collides with them. */
const OFF_MAP = 1e7;
const GRID_CELL = 16;
const SCHEDULE_EVERY = 1;

function blankBlackboard(): Agent['bb'] {
  return {
    poi: null,
    cricketSlot: -1,
    partner: null,
    chaser: false,
    chaiGroup: 0,
    chaiSlot: 0,
    pause: 0,
    attention: 0,
    dwell: 0,
  };
}

/**
 * The town's people: each has a role, a schedule by game hour and a behaviour tree. The tree
 * decides what they want (walk to the bus stand, sit on a bench, stand and talk); steering
 * carries it out. People appear and disappear out of the player's sight, so fewer are around at night.
 */
export class PeopleSystem {
  readonly peds: Agent[] = [];
  private readonly nav: PedNav;
  private readonly pois: PoiSet;
  private readonly grid: CollisionGrid;
  private readonly world: PeopleWorld;
  private readonly steer: SteerCfg;
  private readonly horns: { x: number; z: number }[] = [];
  private readonly off: () => void;
  private readonly houseBlocks: number[];
  private readonly rng: () => number;
  private hour = 7.5;
  private scheduleAcc = 0;
  private player = { x: 0, z: 0 };
  private blockOfLandmark: Record<'market' | 'park' | 'temple' | 'bus', number>;

  constructor(
    private readonly cfg: PeopleConfig,
    private readonly bus: EventBus<GameEvents>,
    seed: number,
  ) {
    this.rng = mulberry32(seed);
    const { town, signals, ped, roles, people, layout } = cfg;
    const lines = town.roads.lines;
    const blocks = blockCenters(lines);
    const pitch = ((lines[1] ?? 0) - (lines[0] ?? 0)) / 2;
    this.nav = new PedNav(
      blocks,
      ped.loopHalf,
      junctionsOf(signals),
      signals.zebra.center,
      pitch,
      layout.colliders,
    );
    this.pois = new PoiSet(town, layout);
    this.grid = new CollisionGrid(layout.colliders, GRID_CELL);
    this.steer = ped.steer;
    const lm = town.landmarks;
    this.blockOfLandmark = {
      market: this.nav.blockOf(lm.market.x, lm.market.z),
      park: this.nav.blockOf(lm.park.x, lm.park.z),
      temple: this.nav.blockOf(lm.temple.x, lm.temple.z),
      bus: this.nav.blockOf(lm.busStand.x, lm.busStand.z),
    };
    const houses = housedBlocks(town);
    this.houseBlocks = houses.map((h) => this.nav.blockOf(h.x, h.z));
    this.world = this.makeWorld();
    this.spawn(roles, people);
    this.off = this.bus.on('horn:honked', (e) => this.horns.push({ x: e.x, z: e.z }));
  }

  /** Everyone who is out (for tests and the minimap). */
  get active(): Agent[] {
    return this.peds.filter((p) => p.active);
  }

  update(dt: number, ctx: PedContext): void {
    this.hour = ctx.hour;
    this.player = ctx.player;
    this.scheduleAcc += dt;
    if (this.scheduleAcc >= SCHEDULE_EVERY) {
      this.scheduleAcc = 0;
      for (const a of this.peds) this.syncSchedule(a);
    }
    const horns = this.horns.splice(0);
    const near = this.active;
    for (const a of near) {
      if (a.state === 'down') {
        this.lie(a, dt);
      } else {
        if (!(ctx.hitter && this.tryKnock(a, ctx.hitter))) this.tryFlee(a, ctx.threats, horns);
        this.think(a, dt);
        this.move(a, dt, near);
        this.softPush(a, ctx);
      }
      a.anim = this.animFor(a);
      pushOutCircle(a, a.radius, [this.grid.near(a.x, a.z, a.radius)]);
      a.halfX = a.halfZ = a.radius;
    }
  }

  /** One frame per person for the renderer. */
  frames(): PersonFrame[] {
    return this.peds.map((a) => ({
      x: a.x,
      z: a.z,
      heading: a.h,
      state: a.anim,
      speed: a.speed,
      lookYaw: a.lookYaw,
      detail: a.active ? 2 : 0,
    }));
  }

  dispose(): void {
    this.off();
    this.peds.length = 0;
    this.horns.length = 0;
  }

  // ---- setup ----------------------------------------------------------------------------

  private makeWorld(): PeopleWorld {
    const { ped, roles } = this.cfg;
    const world: PeopleWorld = {
      nav: this.nav,
      pois: this.pois,
      rng: this.rng,
      def: ped,
      behavior: roles.behavior,
      get player() {
        return { x: 0, z: 0 };
      },
      canCross: () => true,
      placeFor: (a) => this.placeFor(a),
      loopPoint: (block) => this.randomLoopPoint(block),
      homePoint: (a) => this.fixedPoint(a.homeBlock, a.id, 1),
      officePoint: (a) => this.fixedPoint(a.workBlock, a.id, 2),
      hour: 0,
    };
    Object.defineProperty(world, 'player', { get: () => this.player });
    Object.defineProperty(world, 'hour', { get: () => this.hour });
    return world;
  }

  private spawn(roles: RolesDef, people: PeopleDef): void {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(this.rng() * list.length)] as T;
    const between = (r: readonly number[]): number =>
      (r[0] ?? 0) + this.rng() * ((r[1] ?? 0) - (r[0] ?? 0));
    for (const name of Object.keys(roles.counts) as RoleName[]) {
      const role = roles.roles[name];
      const byRole: Agent[] = [];
      for (let i = 0; i < roles.counts[name]; i++) {
        const spec = makePerson(this.rng, people, { age: pick(role.ages) });
        spec.look.bag = role.bag;
        const radius = bodyRadius(spec, people.radius);
        const home = pick(this.houseBlocks);
        const agent: Agent = {
          kind: 'pedestrian',
          id: this.peds.length,
          role: name,
          spec,
          radius,
          baseSpeed: between(role.speed) * speedFactor(spec, people),
          x: OFF_MAP,
          z: OFF_MAP,
          vx: 0,
          vz: 0,
          h: this.rng() * Math.PI * 2,
          halfX: radius,
          halfZ: radius,
          speed: 0,
          anim: 'idle',
          lookYaw: 0,
          active: false,
          activity: 'away',
          homeBlock: home,
          workBlock: pick(this.houseBlocks.filter((b) => b !== home)),
          startDelay: this.rng() * roles.startSpread,
          state: 'normal',
          timer: 0,
          dirX: 0,
          dirZ: 0,
          gatherX: 0,
          gatherZ: 0,
          focusX: 0,
          focusZ: 0,
          commuteTo: 'office',
          slideX: 0,
          slideZ: 0,
          intent: standIntent('idle'),
          leader: null,
          side: 1,
          lod: 2,
          treeAcc: this.rng() * roles.behavior.treeEvery,
          bb: blankBlackboard(),
          tree: buildTree(roles.behavior),
        };
        this.peds.push(agent);
        byRole.push(agent);
      }
      this.assignGroups(name, byRole);
    }
  }

  /** Cricket and chase pairs for kids; chai groups at their stalls. */
  private assignGroups(name: RoleName, members: Agent[]): void {
    if (name === 'kid') {
      members.forEach((k, i) => {
        if (i < 4) k.bb.cricketSlot = i;
      });
      const rest = members.slice(4);
      if (rest.length >= 2) {
        const [a, b] = rest as [Agent, Agent];
        a.bb.partner = b;
        b.bb.partner = a;
        a.bb.chaser = true;
      }
    }
    if (name === 'chai' || name === 'chaiLate') {
      const stall = name === 'chai' ? 0 : 2;
      members.forEach((m, i) => {
        m.bb.chaiGroup = name === 'chai' && i >= 3 ? 1 : stall;
        m.bb.chaiSlot = name === 'chai' && i >= 3 ? i - 3 : i;
      });
    }
  }

  // ---- schedule -------------------------------------------------------------------------

  /** Start or stop a person's activity when the game hour crosses a schedule entry. */
  private syncSchedule(a: Agent): void {
    const { roles } = this.cfg;
    const role = roles.roles[a.role];
    const entry = entryAt(role, this.hour);
    const far = Math.hypot(a.x - this.player.x, a.z - this.player.z) > roles.hideDistance;
    if (entry.do === 'away') {
      // Commuters finish their walk (they vanish on arrival); everyone else leaves once out of sight.
      if (a.active && far && a.activity !== 'commute') this.deactivate(a);
      if (!a.active) a.activity = 'away';
      return;
    }
    const changed =
      entry.do !== a.activity || (entry.do === 'commute' && entry.target !== a.commuteTo);
    if (!a.active) {
      // Only commuters and bus-stop waiters set off at staggered times; everyone else starts at once.
      const staggered = entry.do === 'commute' || entry.do === 'busstop';
      const readyAt = entry.from + (staggered ? a.startDelay * (entry.to - entry.from) : 0);
      if (this.hour < readyAt) return;
      this.beginActivity(a, entry.do, entry.target);
      const spot = this.placeFor(a);
      if (Math.hypot(spot.x - this.player.x, spot.z - this.player.z) < roles.hideDistance) {
        a.activity = 'away';
        return;
      }
      a.x = spot.x;
      a.z = spot.z;
      a.vx = a.vz = 0;
      a.active = true;
      return;
    }
    if (changed) this.beginActivity(a, entry.do, entry.target);
  }

  private beginActivity(a: Agent, activity: Agent['activity'], target?: 'home' | 'office'): void {
    a.activity = activity;
    if (activity === 'commute') a.commuteTo = target ?? 'office';
    this.pois.release(a.id);
    a.bb = {
      ...blankBlackboard(),
      cricketSlot: a.bb.cricketSlot,
      partner: a.bb.partner,
      chaser: a.bb.chaser,
      chaiGroup: a.bb.chaiGroup,
      chaiSlot: a.bb.chaiSlot,
    };
    a.tree.reset();
    a.state = 'normal';
  }

  private deactivate(a: Agent): void {
    a.active = false;
    a.x = a.z = OFF_MAP;
    this.pois.release(a.id);
    a.tree.reset();
  }

  /** Where a person appears when an activity starts. */
  private placeFor(a: Agent): { x: number; z: number } {
    switch (a.activity) {
      case 'commute':
        return a.commuteTo === 'office'
          ? this.fixedPoint(a.homeBlock, a.id, 1)
          : this.fixedPoint(a.workBlock, a.id, 2);
      case 'shop':
      case 'vend':
        return this.randomLoopPoint(this.blockOfLandmark.market);
      case 'temple':
        return this.randomLoopPoint(this.blockOfLandmark.temple);
      case 'play':
      case 'jog':
        return this.randomLoopPoint(this.blockOfLandmark.park);
      case 'busstop':
        return this.randomLoopPoint(this.blockOfLandmark.bus);
      case 'chat': {
        const poi = this.pois.of('chai').filter((p) => p.group === a.bb.chaiGroup)[a.bb.chaiSlot];
        return this.randomLoopPoint(poi ? this.nav.blockOf(poi.x, poi.z) : a.homeBlock);
      }
      default:
        return this.randomLoopPoint(a.homeBlock);
    }
  }

  private randomLoopPoint(block: number): { x: number; z: number } {
    const loop = this.nav.loops[block];
    return loop ? loopPoint(loop, this.rng() * loop.length) : { x: 0, z: 0 };
  }

  /** The same spot every time for a given person (their home / office door). */
  private fixedPoint(block: number, id: number, salt: number): { x: number; z: number } {
    const loop = this.nav.loops[block];
    return loop
      ? loopPoint(loop, (((id * 37.7 + salt * 91.3) % loop.length) + loop.length) % loop.length)
      : { x: 0, z: 0 };
  }

  // ---- thinking and moving --------------------------------------------------------------

  private think(a: Agent, dt: number): void {
    a.treeAcc += dt;
    const every = this.cfg.roles.behavior.treeEvery;
    if (a.treeAcc < every) return;
    const ctx: BtCtx = { a, w: this.world, dt: a.treeAcc };
    a.treeAcc = 0;
    a.tree.tick(ctx);
  }

  private move(a: Agent, dt: number, others: readonly Body[]): void {
    const i = a.intent;
    const boxes = this.grid.near(a.x, a.z, 2);
    if (i.kind === 'move') {
      steerBody(a, { x: i.x, z: i.z, speed: i.speed }, others, boxes, this.steer, dt);
    } else {
      steerBody(a, null, others, boxes, this.steer, dt);
      if (i.facing !== null) a.h = turnToward(a.h, i.facing, this.steer.turnRate * dt);
    }
    a.speed = Math.hypot(a.vx, a.vz);
  }

  private animFor(a: Agent): AnimState {
    if (a.state === 'down') {
      const k = this.cfg.ped.knock;
      return a.timer < k.fallTime + k.lieTime ? 'fall' : 'getup';
    }
    if (a.intent.kind === 'stand' && a.speed < STILL) return a.intent.anim;
    if (a.speed > RUN_ABOVE) return 'run';
    return a.speed > STILL ? 'walk' : 'idle';
  }

  // ---- reactions (danger and being hit) ------------------------------------------------

  private tryKnock(a: Agent, h: Hitter): boolean {
    const k = this.cfg.ped.knock;
    if (h.speed <= k.speed) return false;
    const reach = h.radius + a.radius;
    const hit = h.offsets.some(
      (o) => Math.hypot(a.x - (h.x + Math.sin(h.h) * o), a.z - (h.z + Math.cos(h.h) * o)) < reach,
    );
    if (!hit) return false;
    a.state = 'down';
    a.timer = 0;
    a.speed = 0;
    a.vx = a.vz = 0;
    a.slideX = Math.sin(h.h) * k.slide;
    a.slideZ = Math.cos(h.h) * k.slide;
    this.bus.emit('ped:knocked', { x: a.x, z: a.z, speed: h.speed });
    return true;
  }

  private tryFlee(
    a: Agent,
    threats: readonly Threat[],
    horns: readonly { x: number; z: number }[],
  ): void {
    if (a.state === 'flee') {
      a.timer -= 1 / 60;
      if (a.timer <= 0) a.state = 'normal';
      return;
    }
    const f = this.cfg.ped.flee;
    for (const t of threats) {
      if (!isHeadingAt(t, a.x, a.z, f.vehicleRange, f.vehicleSpeed, f.headingCos)) continue;
      const d = dodgeDirection(t, a.x, a.z);
      this.startFlee(a, d.x, d.z);
      return;
    }
    for (const horn of horns) {
      if (Math.hypot(a.x - horn.x, a.z - horn.z) > f.hornRange) continue;
      const d = awayFrom(horn.x, horn.z, a.x, a.z);
      this.startFlee(a, d.x, d.z);
      return;
    }
  }

  private startFlee(a: Agent, dx: number, dz: number): void {
    const t = this.cfg.ped.flee.time;
    a.state = 'flee';
    a.timer = (t[0] ?? 1) + this.rng() * ((t[1] ?? 1) - (t[0] ?? 1));
    a.dirX = dx;
    a.dirZ = dz;
    a.treeAcc = this.cfg.roles.behavior.treeEvery;
  }

  /** Knocked over: fall, slide, lie, get up; the behaviour tree then takes them back to what they were doing. */
  private lie(a: Agent, dt: number): void {
    const k = this.cfg.ped.knock;
    a.timer += dt;
    a.x += a.slideX * dt;
    a.z += a.slideZ * dt;
    const decay = Math.exp(-k.slideDecay * dt);
    a.slideX *= decay;
    a.slideZ *= decay;
    a.speed = 0;
    if (a.timer < k.fallTime + k.lieTime + k.riseTime) return;
    a.state = 'normal';
    a.slideX = a.slideZ = 0;
    a.tree.reset();
    a.treeAcc = this.cfg.roles.behavior.treeEvery;
  }

  /** People on foot and slow vehicles nudge people aside instead of knocking them down. */
  private softPush(a: Agent, ctx: PedContext): void {
    if (ctx.foot) this.pushFrom(a, ctx.foot.x, ctx.foot.z, ctx.foot.radius);
    const h = ctx.hitter;
    if (!h) return;
    for (const o of h.offsets)
      this.pushFrom(a, h.x + Math.sin(h.h) * o, h.z + Math.cos(h.h) * o, h.radius);
  }

  private pushFrom(a: Agent, cx: number, cz: number, radius: number): void {
    const min = radius + a.radius;
    const dist = Math.hypot(a.x - cx, a.z - cz);
    if (dist >= min) return;
    const away = awayFrom(cx, cz, a.x, a.z);
    const move = (min - dist) * this.cfg.ped.pushFactor;
    a.x += away.x * move;
    a.z += away.z * move;
  }
}
