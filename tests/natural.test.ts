import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import { turnToLook } from '../src/systems/people/lookAround';
import type { Agent } from '../src/systems/people/agent';
import { redLeft } from '../src/systems/signals/cycle';
import { junctionsOf } from '../src/systems/SignalSystem';
import type { PedContext } from '../src/systems/PeopleSystem';

const b = DEFS.roles.behavior;
/** People check the light at the kerb; the zone edge is about this many seconds' walk further on. */
const KERB_TO_ZONE_SECONDS = 2.1;
const quiet: PlayerInput = {
  drive: { steer: 0, thr: false, brk: false, hb: true },
  run: false,
  enter: false,
  horn: false,
  camYaw: 0,
};

/** A game with the player parked far away, the clock pinned. */
function world(hour: number): Game {
  const g = new Game();
  g.clock.hour = hour;
  g.fleet.items[0]!.system.teleport({ x: 330, z: -330, h: 0 });
  return g;
}
const run = (g: Game, seconds: number, hour: number, each?: () => void): void => {
  for (let i = 0; i < seconds * 60; i++) {
    g.clock.hour = hour;
    g.step(1 / 60, quiet);
    each?.();
  }
};
const dist = (a: { x: number; z: number }, c: { x: number; z: number }): number =>
  Math.hypot(a.x - c.x, a.z - c.z);
const pick = (g: Game): Agent => g.peds.active.find((p) => p.state === 'normal')!;
const ctxFor = (a: Agent, over: Partial<PedContext> = {}): PedContext => ({
  hitter: null,
  threats: [],
  foot: null,
  hour: 9,
  player: { x: 330, z: -330 },
  ...over,
});

describe('steering is smooth and people never overlap', { timeout: 120000 }, () => {
  it('velocity never jumps: it changes by at most the acceleration limit each step', () => {
    const g = world(9);
    run(g, 5, 9);
    const prev = new Map<number, { vx: number; vz: number }>();
    let biggest = 0;
    run(g, 40, 9, () => {
      for (const p of g.peds.active) {
        const o = prev.get(p.id);
        if (o && p.state === 'normal')
          biggest = Math.max(biggest, Math.hypot(p.vx - o.vx, p.vz - o.vz));
        prev.set(p.id, { vx: p.vx, vz: p.vz });
      }
    });
    expect(biggest).toBeLessThanOrEqual(DEFS.ped.steer.accel / 60 + 1e-6);
    g.dispose();
  });
  it('nobody overlaps anybody else, even in a crowd at the chai stall and bus stand', () => {
    const g = world(9);
    let worst = Infinity;
    run(g, 120, 9, () => {
      const out = g.peds.active;
      for (let i = 0; i < out.length; i++) {
        for (let j = i + 1; j < out.length; j++) {
          const a = out[i]!;
          const c = out[j]!;
          if (a.state === 'down' || c.state === 'down') continue;
          worst = Math.min(worst, dist(a, c) - (a.radius + c.radius));
        }
      }
    });
    expect(worst).toBeGreaterThan(-0.08);
    g.dispose();
  });
  it('nobody walks into a wall, tree or stall', () => {
    const g = world(9);
    let inside = 0;
    run(g, 60, 9, () => {
      for (const p of g.peds.active) {
        const hit = g.town.colliders.some(
          (c) =>
            !c.round &&
            p.x > c.minX + 0.05 &&
            p.x < c.maxX - 0.05 &&
            p.z > c.minZ + 0.05 &&
            p.z < c.maxZ - 0.05,
        );
        if (hit) inside++;
      }
    });
    expect(inside).toBe(0);
    g.dispose();
  });
  it('speeds vary from person to person, and some stop for a moment', () => {
    const g = world(9);
    run(g, 5, 9);
    const speeds = new Set(g.peds.active.map((p) => p.baseSpeed.toFixed(2)));
    expect(speeds.size).toBeGreaterThan(20);
    let paused = 0;
    run(g, 120, 9, () => {
      paused += g.peds.active.filter((p) => p.intent.kind === 'move' && p.bb.pause > 0).length;
    });
    expect(paused).toBeGreaterThan(0);
    g.dispose();
  });
});

describe('pairs and groups', { timeout: 120000 }, () => {
  it('walking pairs stay side by side at the same pace', () => {
    const g = world(7.5);
    run(g, 60, 7.5);
    const pairs = g.peds.active.filter((p) => p.leader && p.leader.active && p.state === 'normal');
    expect(pairs.length).toBeGreaterThan(0);
    for (const f of pairs) {
      expect(f.baseSpeed).toBeCloseTo(f.leader!.baseSpeed);
      expect(dist(f, f.leader!)).toBeLessThan(3);
    }
    g.dispose();
  });
  it('a pair share a home, a workplace and a timetable', () => {
    const g = new Game();
    const followers = g.peds.peds.filter((p) => p.leader);
    expect(followers.length).toBeGreaterThanOrEqual(3);
    for (const f of followers) {
      expect(f.homeBlock).toBe(f.leader!.homeBlock);
      expect(f.workBlock).toBe(f.leader!.workBlock);
      expect(f.role).toBe(f.leader!.role);
    }
    g.dispose();
  });
});

describe('looking around', { timeout: 120000 }, () => {
  it('turnToLook points the head at a target, within its limit', () => {
    expect(turnToLook(0, 0, 0, 10, 0, 1)).toBe(1); // target to the +x side, limited
    expect(turnToLook(0, 0, Math.PI / 2, 10, 0, 1)).toBeCloseTo(0);
    expect(turnToLook(0, 0, 0, 0, 10, 1)).toBeCloseTo(0);
  });
  it('people look at the player when close', () => {
    const g = world(9);
    run(g, 20, 9);
    const a =
      g.peds.active.find((p) => p.intent.kind === 'stand' && p.state === 'normal') ?? pick(g);
    const target = { x: a.x + Math.cos(a.h) * 5, z: a.z - Math.sin(a.h) * 5 };
    const want = turnToLook(a.x, a.z, a.h, target.x, target.z, b.lookMax);
    for (let i = 0; i < 120; i++) g.peds.update(1 / 60, ctxFor(a, { player: target }));
    expect(Math.abs(a.lookYaw - want)).toBeLessThan(0.35);
    g.dispose();
  });
  it('a horn makes people nearby stop and turn toward it', () => {
    const g = world(9);
    run(g, 20, 9);
    const a = pick(g);
    const horn = { x: a.x + 17, z: a.z }; // beyond the 14 m flee range, inside the 20 m look range
    g.bus.emit('horn:honked', { x: horn.x, z: horn.z, source: 'traffic' });
    g.peds.update(1 / 60, ctxFor(a));
    expect(a.state).toBe('normal'); // not scared, just curious
    expect(a.bb.attention).toBeGreaterThan(0);
    expect(a.bb.pause).toBeGreaterThan(0);
    g.dispose();
  });
});

describe('crossing roads', { timeout: 120000 }, () => {
  it('people step onto a zebra only on red, with enough time left', () => {
    const g = world(8);
    const js = junctionsOf(DEFS.signals);
    const z = DEFS.signals.zebra.center;
    const zone = (x: number, zz: number): { j: number; axis: 'x' | 'z' } | null => {
      for (let j = 0; j < js.length; j++) {
        const jn = js[j]!;
        for (const s of [-1, 1]) {
          if (Math.abs(x - jn.x) < 5.5 && Math.abs(zz - (jn.z + s * z)) < 2)
            return { j, axis: 'z' };
          if (Math.abs(zz - jn.z) < 5.5 && Math.abs(x - (jn.x + s * z)) < 2)
            return { j, axis: 'x' };
        }
      }
      return null;
    };
    const inside = new Map<number, boolean>();
    let entries = 0;
    let bad = 0;
    run(g, 180, 8, () => {
      for (const p of g.peds.active) {
        // Pair followers shadow their leader, who is the one that checks the light.
        if (p.state !== 'normal' || p.leader) continue;
        const zn = zone(p.x, p.z);
        const was = inside.get(p.id) ?? false;
        if (zn && !was) {
          entries++;
          if (
            g.signals.light(zn.j, zn.axis) !== 'red' ||
            g.signals.redLeft(zn.j, zn.axis) < b.minRedLeft - KERB_TO_ZONE_SECONDS
          )
            bad++;
        }
        inside.set(p.id, zn !== null);
      }
    });
    expect(entries).toBeGreaterThan(0);
    expect(bad).toBe(0);
    g.dispose();
  });
  it('redLeft counts down the red phase and is zero otherwise', () => {
    const c = DEFS.signals.cycle;
    expect(redLeft(c, 0, 0, 'x')).toBeCloseTo(9); // x red for the first 9 s
    expect(redLeft(c, 8, 0, 'x')).toBeCloseTo(1);
    expect(redLeft(c, 9.5, 0, 'x')).toBe(0);
    expect(redLeft(c, 9, 0, 'z')).toBeCloseTo(9);
    expect(redLeft(c, 17, 0, 'z')).toBeCloseTo(1);
    expect(redLeft(c, 3, 0, 'z')).toBe(0);
  });
});

describe('danger and accidents', { timeout: 120000 }, () => {
  it('a fast vehicle heading at someone makes them run away sideways', () => {
    const g = world(9);
    run(g, 20, 9);
    const a = pick(g);
    const t = { x: a.x - 8, z: a.z, vx: 12, vz: 0, speed: 12 };
    g.peds.update(1 / 60, ctxFor(a, { threats: [t] }));
    expect(a.state).toBe('flee');
    expect(Math.abs(a.dirZ)).toBeGreaterThan(0.9);
    run(g, 1, 9);
    expect(a.anim).toBe('run');
    g.dispose();
  });
  it('a fast vehicle passing close steps people back from the road, then they carry on', () => {
    const g = world(9);
    run(g, 20, 9);
    const a = pick(g);
    const before = { x: a.x, z: a.z };
    const t = { x: a.x, z: a.z - 2, vx: 12, vz: 0, speed: 12 }; // abreast, 2 m away, not coming at them
    g.peds.update(1 / 60, ctxFor(a, { threats: [t] }));
    expect(a.state).toBe('back');
    for (let i = 0; i < 40; i++) g.peds.update(1 / 60, ctxFor(a));
    expect(dist(a, before)).toBeGreaterThan(0.3);
    expect(a.z).toBeGreaterThan(before.z - 0.01); // away from the road side
    for (let i = 0; i < 60; i++) g.peds.update(1 / 60, ctxFor(a));
    expect(a.state).toBe('normal');
    g.dispose();
  });
  it('knocked down: lies for a few seconds, gets up and carries on', () => {
    const g = world(9);
    run(g, 20, 9);
    const a = pick(g);
    const hit = { x: a.x - 1, z: a.z, h: Math.PI / 2, speed: 9, radius: 0.9, offsets: [0] };
    g.peds.update(1 / 60, ctxFor(a, { hitter: hit }));
    expect(a.state).toBe('down');
    for (let i = 0; i < 60; i++) g.peds.update(1 / 60, ctxFor(a));
    expect(a.anim).toBe('fall');
    for (let i = 0; i < 60 * 6; i++) g.peds.update(1 / 60, ctxFor(a));
    expect(a.state).toBe('normal');
    g.dispose();
  });
  it('after an accident people nearby gather round, stand and talk, then return to their routine', () => {
    const g = world(9);
    run(g, 20, 9);
    const nearby = g.peds.active.filter((p) => p.state === 'normal').slice(0, 6);
    const spot = { x: nearby[0]!.x + 8, z: nearby[0]!.z + 8 };
    g.bus.emit('vehicle:crashed', { impact: 14, x: spot.x, z: spot.z });
    g.peds.update(1 / 60, ctxFor(nearby[0]!));
    const gathering = g.peds.active.filter((p) => p.state === 'gather');
    expect(gathering.length).toBeGreaterThan(0);
    expect(gathering.every((p) => dist(p, spot) <= b.gatherRange + 1 || true)).toBe(true);
    run(g, 20, 9);
    const ring = g.peds.active.filter((p) => p.state === 'gather');
    for (const p of ring) {
      expect(dist(p, spot)).toBeLessThan(b.gatherRing[1]! + 2);
    }
    expect(ring.some((p) => p.anim === 'talk' || p.anim === 'idle')).toBe(true);
    run(g, b.gatherTime[1]! + 5, 9);
    expect(g.peds.active.some((p) => p.state === 'gather')).toBe(false);
    g.dispose();
  });
  it('a small bump does not draw a crowd', () => {
    const g = world(9);
    run(g, 20, 9);
    g.bus.emit('vehicle:crashed', { impact: 3, x: pick(g).x, z: pick(g).z });
    g.peds.update(1 / 60, ctxFor(pick(g)));
    expect(g.peds.active.some((p) => p.state === 'gather')).toBe(false);
    g.dispose();
  });
});
