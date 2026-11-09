import type { EventBus } from '../core/EventBus';
import { turnToward } from '../core/math';
import type { AnimState, PersonFrame } from '../core/humanoidTypes';
import type { GameEvents } from '../core/missionTypes';
import type { PedDef } from '../core/pedTypes';
import type { PeopleDef } from '../core/peopleDefTypes';
import type { RolesDef } from '../core/rolesTypes';
import type { Light, SignalDef } from '../core/signalTypes';
import type { TownDef, TownLayout } from '../core/townTypes';
import { mulberry32 } from '../core/rng';
import { pushOutCircle } from './collision';
import { CollisionGrid } from './collisionGrid';
import type { Agent, BtCtx, PeopleWorld } from './people/agent';
import { updateLook } from './people/lookAround';
import { PedNav } from './people/nav';
import { PoiSet } from './people/pois';
import { Reactions, type Hitter, type ReactionInput } from './people/reactions';
import { Routine } from './people/routine';
import { assignLod } from './people/lod';
import { createAgents } from './people/spawn';
import { resolveOverlaps, steerBody, type Body, type SteerCfg } from './people/steering';
import { blockCenters, housedBlocks } from './town/layout';
import { junctionsOf } from './SignalSystem';

export type { Hitter };

export interface PedContext extends ReactionInput {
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
  /** Traffic lights, so people cross only on red. */
  crossing: {
    light(junction: number, axis: 'x' | 'z'): Light;
    redLeft(junction: number, axis: 'x' | 'z'): number;
  };
}

/** Above this ground speed (m/s) a person is running rather than walking. */
const RUN_ABOVE = 2.8;
/** Moving slower than this (m/s) counts as standing still. */
const STILL = 0.15;
const GRID_CELL = 16;
const SCHEDULE_EVERY = 1;
const OVERLAP_PASSES = 2;
/** Far-away people are not checked against neighbours. */
const NONE: readonly Body[] = [];

/**
 * The town's people. Each has a role, a schedule by game hour and a behaviour tree that decides
 * what they want (walk to the bus stand, sit on a bench, chat at a chai stall). Steering carries
 * it out smoothly without bumping into anyone; reactions interrupt for danger and accidents.
 */
export class PeopleSystem {
  readonly peds: Agent[];
  private readonly nav: PedNav;
  private readonly pois: PoiSet;
  private readonly grid: CollisionGrid;
  private readonly world: PeopleWorld;
  private readonly steer: SteerCfg;
  private readonly routine: Routine;
  private readonly reactions: Reactions;
  private readonly rng: () => number;
  private hour = 7.5;
  private time = 0;
  private scheduleAcc = 0;
  private readonly lodScratch: { s: Agent; d: number }[] = [];
  private player = { x: 0, z: 0 };

  constructor(
    private readonly cfg: PeopleConfig,
    bus: EventBus<GameEvents>,
    seed: number,
  ) {
    this.rng = mulberry32(seed);
    const { town, signals, ped, roles, people, layout } = cfg;
    const lines = town.roads.lines;
    const pitch = ((lines[1] ?? 0) - (lines[0] ?? 0)) / 2;
    this.nav = new PedNav(
      blockCenters(lines),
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
    this.routine = new Routine(roles, this.nav, this.pois, this.rng, {
      market: this.nav.blockOf(lm.market.x, lm.market.z),
      park: this.nav.blockOf(lm.park.x, lm.park.z),
      temple: this.nav.blockOf(lm.temple.x, lm.temple.z),
      bus: this.nav.blockOf(lm.busStand.x, lm.busStand.z),
    });
    this.reactions = new Reactions(ped, roles.behavior, bus, this.rng);
    const houseBlocks = housedBlocks(town).map((h) => this.nav.blockOf(h.x, h.z));
    this.peds = createAgents(roles, people, this.rng, houseBlocks);
    this.world = this.makeWorld();
  }

  /** Everyone who is out. */
  get active(): Agent[] {
    return this.peds.filter((p) => p.active);
  }

  update(dt: number, ctx: PedContext): void {
    this.hour = ctx.hour;
    this.player = ctx.player;
    this.time += dt;
    this.scheduleAcc += dt;
    if (this.scheduleAcc >= SCHEDULE_EVERY) {
      this.scheduleAcc = 0;
      for (const a of this.peds) this.routine.sync(a, this.hour, this.player);
    }

    const out = this.active;
    assignLod(out, this.player, this.cfg.roles.lod, this.lodScratch);
    const wake = (a: Agent): void => this.wake(a);
    this.reactions.begin(out, ctx, wake);
    const behavior = this.cfg.roles.behavior;
    for (const a of out) {
      if (a.state === 'down') {
        if (this.reactions.lie(a, dt)) wake(a);
      } else {
        this.reactions.tick(a, dt, wake);
        this.think(a, dt);
        this.move(a, dt, a.lod === 0 ? NONE : out);
        this.reactions.softPush(a, ctx);
      }
      if (a.lod > 0) updateLook(a, dt, this.time, this.player, behavior);
      a.anim = this.animFor(a);
    }
    // Nobody may overlap anybody else or a solid object.
    for (let i = 0; i < OVERLAP_PASSES; i++) resolveOverlaps(out);
    for (const a of out) {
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
      detail: a.active ? a.lod : 0,
    }));
  }

  dispose(): void {
    this.reactions.dispose();
    this.peds.length = 0;
  }

  private makeWorld(): PeopleWorld {
    const { ped, roles, crossing } = this.cfg;
    const player = (): { x: number; z: number } => this.player;
    const hour = (): number => this.hour;
    return {
      nav: this.nav,
      pois: this.pois,
      rng: this.rng,
      def: ped,
      behavior: roles.behavior,
      get player() {
        return player();
      },
      get hour() {
        return hour();
      },
      canCross: (c) =>
        crossing.light(c.junction, c.axis) === 'red' &&
        crossing.redLeft(c.junction, c.axis) >= roles.behavior.minRedLeft,
      placeFor: (a) => this.routine.placeFor(a),
      loopPoint: (block) => this.routine.randomLoopPoint(block),
      homePoint: (a) => this.routine.fixedPoint(a.homeBlock, a.id, 1),
      officePoint: (a) => this.routine.fixedPoint(a.workBlock, a.id, 2),
    };
  }

  /** Make a person's behaviour tree run on the very next step. */
  private wake(a: Agent): void {
    a.tree.reset();
    // Run on the very next step, whatever the person's level of detail.
    a.treeAcc = this.cfg.roles.behavior.treeEveryFar;
  }

  private think(a: Agent, dt: number): void {
    const b = this.cfg.roles.behavior;
    if (a.leader?.active && a.leader.activity === a.activity && a.state === 'normal') {
      this.follow(a);
      return;
    }
    a.treeAcc += dt;
    if (a.treeAcc < (a.lod === 0 ? b.treeEveryFar : b.treeEvery)) return;
    const ctx: BtCtx = { a, w: this.world, dt: a.treeAcc };
    a.treeAcc = 0;
    a.tree.tick(ctx);
    // Small pauses while walking.
    const [lo = 1, hi = 2] = b.walkPauseRange;
    if (
      a.intent.kind === 'move' &&
      a.speed <= RUN_ABOVE &&
      a.bb.pause <= 0 &&
      this.rng() < b.walkPause * b.treeEvery
    ) {
      a.bb.pause = lo + this.rng() * (hi - lo);
    }
  }

  /** Walk beside the leader at their pace, or stand with them when they stop. */
  private follow(a: Agent): void {
    const l = a.leader as Agent;
    const b = this.cfg.roles.behavior;
    if (l.intent.kind === 'stand' && l.speed < STILL) {
      a.intent = {
        ...l.intent,
        x: a.x,
        z: a.z,
        anim: l.intent.anim === 'sit' ? 'idle' : l.intent.anim,
      };
      return;
    }
    const fx = Math.sin(l.h);
    const fz = Math.cos(l.h);
    const tx = l.x + fz * a.side * b.pairGap - fx * 0.3;
    const tz = l.z - fx * a.side * b.pairGap - fz * 0.3;
    const gap = Math.hypot(tx - a.x, tz - a.z);
    const speed = gap > 1.5 ? l.baseSpeed * b.pairCatchUp : Math.max(l.speed, 0.4);
    a.intent = { kind: 'move', x: tx, z: tz, speed, anim: 'walk', facing: null };
  }

  private move(a: Agent, dt: number, others: readonly Body[]): void {
    const b = this.cfg.roles.behavior;
    const boxes = a.lod === 0 ? [] : this.grid.near(a.x, a.z, 2);
    let goal: { x: number; z: number; speed: number } | null = null;
    let facing: number | null = null;
    if (a.state === 'back') {
      goal = {
        x: a.x + a.dirX * b.stepBackMove,
        z: a.z + a.dirZ * b.stepBackMove,
        speed: b.stepBackMove / b.stepBackTime,
      };
    } else if (a.bb.pause > 0) {
      a.bb.pause -= dt; // stopped for a moment (a pause, or turning to a horn)
    } else if (a.intent.kind === 'move') {
      goal = { x: a.intent.x, z: a.intent.z, speed: a.intent.speed };
    } else {
      facing = a.intent.facing;
    }
    steerBody(a, goal, others, boxes, this.steer, dt);
    if (facing !== null && !goal) a.h = turnToward(a.h, facing, this.steer.turnRate * dt);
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
}
