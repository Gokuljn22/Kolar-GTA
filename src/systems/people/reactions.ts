import type { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/missionTypes';
import type { PedDef } from '../../core/pedTypes';
import type { BehaviorCfg } from '../../core/rolesTypes';
import type { Agent } from './agent';
import { awayFrom, dodgeDirection, isHeadingAt, type Threat } from '../ped/threats';

/** The player's vehicle as seen by people: circles along its heading. */
export interface Hitter {
  x: number;
  z: number;
  h: number;
  speed: number;
  radius: number;
  offsets: readonly number[];
}

export interface ReactionInput {
  hitter: Hitter | null;
  threats: readonly Threat[];
  foot: { x: number; z: number; radius: number } | null;
}

const between = (rng: () => number, r: readonly number[]): number =>
  (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));

/**
 * How people react to the world: get knocked down, run from danger, step back from fast
 * vehicles, turn to a horn, and gather around an accident, then go back to what they were doing.
 */
export class Reactions {
  private horns: { x: number; z: number }[] = [];
  private accidents: { x: number; z: number }[] = [];
  private readonly offs: (() => void)[];

  constructor(
    private readonly ped: PedDef,
    private readonly b: BehaviorCfg,
    private readonly bus: EventBus<GameEvents>,
    private readonly rng: () => number,
  ) {
    this.offs = [
      bus.on('horn:honked', (e) => this.horns.push({ x: e.x, z: e.z })),
      bus.on('ped:knocked', (e) => this.accidents.push({ x: e.x, z: e.z })),
      bus.on('vehicle:crashed', (e) => {
        if (e.impact >= b.gatherImpact) this.accidents.push({ x: e.x, z: e.z });
      }),
    ];
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.horns.length = 0;
    this.accidents.length = 0;
  }

  /** New events for this step: who got hit, who runs, who steps back, who turns to look or gathers. */
  begin(active: readonly Agent[], input: ReactionInput, wake: (a: Agent) => void): void {
    const horns = this.horns.splice(0);
    const accidents = this.accidents.splice(0);
    for (const a of active) {
      if (a.state === 'down') continue;
      if (input.hitter && this.tryKnock(a, input.hitter)) continue;
      this.tryFlee(a, input.threats, horns, wake);
      this.tryStepBack(a, input.threats, wake);
      for (const h of horns) this.hearHorn(a, h);
      this.tryGather(a, accidents, wake);
    }
  }

  /** Count down flee / step back / gather; when one ends the person goes back to their routine. */
  tick(a: Agent, dt: number, wake: (a: Agent) => void): void {
    if (a.state === 'normal' || a.state === 'down') return;
    a.timer -= dt;
    if (a.timer > 0) return;
    a.state = 'normal';
    a.bb.pause = 0;
    wake(a);
  }

  /** Knocked over: fall, slide, lie, get up. Returns true once they are back on their feet. */
  lie(a: Agent, dt: number): boolean {
    const k = this.ped.knock;
    a.timer += dt;
    a.x += a.slideX * dt;
    a.z += a.slideZ * dt;
    const decay = Math.exp(-k.slideDecay * dt);
    a.slideX *= decay;
    a.slideZ *= decay;
    a.speed = 0;
    if (a.timer < k.fallTime + k.lieTime + k.riseTime) return false;
    a.state = 'normal';
    a.slideX = a.slideZ = 0;
    return true;
  }

  /** People on foot and slow vehicles nudge people aside instead of knocking them down. */
  softPush(a: Agent, input: ReactionInput): void {
    if (input.foot) this.pushFrom(a, input.foot.x, input.foot.z, input.foot.radius);
    const h = input.hitter;
    if (!h) return;
    for (const o of h.offsets)
      this.pushFrom(a, h.x + Math.sin(h.h) * o, h.z + Math.cos(h.h) * o, h.radius);
  }

  private tryKnock(a: Agent, h: Hitter): boolean {
    const k = this.ped.knock;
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

  /** Run from a vehicle heading straight at you, or away from a horn right beside you. */
  private tryFlee(
    a: Agent,
    threats: readonly Threat[],
    horns: readonly { x: number; z: number }[],
    wake: (a: Agent) => void,
  ): void {
    if (a.state === 'flee') return;
    const f = this.ped.flee;
    for (const t of threats) {
      if (!isHeadingAt(t, a.x, a.z, f.vehicleRange, f.vehicleSpeed, f.headingCos)) continue;
      const d = dodgeDirection(t, a.x, a.z);
      this.start(a, 'flee', between(this.rng, f.time), d.x, d.z, wake);
      return;
    }
    for (const horn of horns) {
      if (Math.hypot(a.x - horn.x, a.z - horn.z) > f.hornRange) continue;
      const d = awayFrom(horn.x, horn.z, a.x, a.z);
      this.start(a, 'flee', between(this.rng, f.time), d.x, d.z, wake);
      return;
    }
  }

  /** A fast vehicle passing close but not coming at them: step back from the road. */
  private tryStepBack(a: Agent, threats: readonly Threat[], wake: (a: Agent) => void): void {
    if (a.state !== 'normal') return;
    const b = this.b;
    for (const t of threats) {
      if (t.speed < b.stepBackSpeed) continue;
      const dx = a.x - t.x;
      const dz = a.z - t.z;
      const along = (dx * t.vx + dz * t.vz) / t.speed;
      const across = Math.abs(dx * t.vz - dz * t.vx) / t.speed;
      if (along < 0 || along > 10 || across > b.stepBackDist) continue;
      const d = dodgeDirection(t, a.x, a.z);
      this.start(a, 'back', b.stepBackTime, d.x, d.z, wake);
      return;
    }
  }

  /** Everyone near an accident walks up to a ring around it and stays a while. */
  private tryGather(
    a: Agent,
    accidents: readonly { x: number; z: number }[],
    wake: (a: Agent) => void,
  ): void {
    if (a.state !== 'normal' && a.state !== 'back') return;
    const b = this.b;
    for (const c of accidents) {
      if (Math.hypot(a.x - c.x, a.z - c.z) > b.gatherRange) continue;
      const angle = this.rng() * Math.PI * 2;
      const r = between(this.rng, b.gatherRing);
      a.gatherX = c.x + Math.sin(angle) * r;
      a.gatherZ = c.z + Math.cos(angle) * r;
      a.focusX = c.x;
      a.focusZ = c.z;
      this.start(a, 'gather', between(this.rng, b.gatherTime), 0, 0, wake);
      return;
    }
  }

  /** Turn toward a horn and stop for a moment to look. */
  private hearHorn(a: Agent, h: { x: number; z: number }): void {
    const b = this.b;
    if (a.state !== 'normal' || Math.hypot(a.x - h.x, a.z - h.z) > b.hornLookRange) return;
    a.bb.attention = b.hornLook;
    a.bb.pause = b.hornLook * 0.75;
    a.focusX = h.x;
    a.focusZ = h.z;
  }

  private start(
    a: Agent,
    state: Agent['state'],
    time: number,
    dx: number,
    dz: number,
    wake: (a: Agent) => void,
  ): void {
    a.state = state;
    a.timer = time;
    a.dirX = dx;
    a.dirZ = dz;
    wake(a);
  }

  private pushFrom(a: Agent, cx: number, cz: number, radius: number): void {
    const min = radius + a.radius;
    const dist = Math.hypot(a.x - cx, a.z - cz);
    if (dist >= min) return;
    const away = awayFrom(cx, cz, a.x, a.z);
    const move = (min - dist) * this.ped.pushFactor;
    a.x += away.x * move;
    a.z += away.z * move;
  }
}
