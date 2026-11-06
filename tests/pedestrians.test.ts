import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import { EventBus } from '../src/core/EventBus';
import type { GameEvents } from '../src/core/missionTypes';
import { mulberry32 } from '../src/core/rng';
import { PedestrianSystem, type Hitter, type PedContext } from '../src/systems/PedestrianSystem';
import { loopPoint, makeLoop, nearestOnLoop } from '../src/systems/ped/loop';
import { awayFrom, dodgeDirection, isHeadingAt, type Threat } from '../src/systems/ped/threats';
import { blockCenters } from '../src/systems/town/layout';

const def = DEFS.ped;

describe('sidewalk loop', () => {
  const loop = makeLoop(40, 120, 32.6);
  it('has the right length and corners', () => {
    expect(loop.length).toBeCloseTo(8 * 32.6);
    expect(loopPoint(loop, 0)).toEqual({ x: 40 - 32.6, z: 120 - 32.6 });
    const half = loopPoint(loop, loop.length / 2);
    expect(half.x).toBeCloseTo(40 + 32.6);
    expect(half.z).toBeCloseTo(120 + 32.6);
    expect(loopPoint(loop, loop.length + 5)).toEqual(loopPoint(loop, 5));
  });
  it('finds the nearest point on the loop', () => {
    const p = loopPoint(loop, 100);
    expect(nearestOnLoop(loop, p.x, p.z)).toBeCloseTo(100);
    // 5 m outside the first edge projects onto it.
    const s = nearestOnLoop(loop, 40, 120 - 32.6 - 5);
    expect(loopPoint(loop, s).z).toBeCloseTo(120 - 32.6);
    expect(loopPoint(loop, s).x).toBeCloseTo(40);
  });
});

describe('threats', () => {
  const car: Threat = { x: 0, z: 0, vx: 0, vz: 10, speed: 10 };
  it('only flees from fast vehicles heading at them within range', () => {
    expect(isHeadingAt(car, 0, 8, 9, 5, 0.7)).toBe(true);
    expect(isHeadingAt(car, 0, 12, 9, 5, 0.7)).toBe(false); // too far
    expect(isHeadingAt(car, 0, -8, 9, 5, 0.7)).toBe(false); // behind it
    expect(isHeadingAt(car, 8, 1, 9, 5, 0.7)).toBe(false); // off to the side
    expect(isHeadingAt({ ...car, vz: 2, speed: 2 }, 0, 8, 9, 5, 0.7)).toBe(false); // too slow
  });
  it('dodges sideways, on their own side', () => {
    const d = dodgeDirection(car, 0.5, 8);
    expect(d.z).toBeCloseTo(0);
    expect(Math.abs(d.x)).toBeCloseTo(1);
    expect(Math.sign(d.x)).toBe(Math.sign(-1 * -0.5)); // the side the pedestrian is on
    expect(awayFrom(0, 0, 3, 4)).toEqual({ x: 0.6, z: 0.8 });
  });
});

function setup() {
  const bus = new EventBus<GameEvents>();
  const blocks = blockCenters(DEFS.town.roads.lines);
  const sys = new PedestrianSystem(
    def,
    blocks,
    bus,
    [],
    mulberry32(5),
    def,
    DEFS.humanoid.gait.stride,
  );
  return { bus, sys };
}
const quiet: PedContext = { hitter: null, threats: [], foot: null };
const run = (sys: PedestrianSystem, secs: number, ctx: PedContext = quiet) => {
  for (let i = 0; i < secs * 60; i++) sys.update(1 / 60, ctx);
};

describe('PedestrianSystem', () => {
  it('has 44 pedestrians spread over the blocks, on their sidewalks', () => {
    const { sys } = setup();
    expect(sys.peds).toHaveLength(44);
    for (const p of sys.peds) {
      const s = nearestOnLoop(p.loop, p.x, p.z);
      const q = loopPoint(p.loop, s);
      expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(0.01);
      expect(p.walkSpeed).toBeGreaterThanOrEqual(1.1);
      expect(p.walkSpeed).toBeLessThanOrEqual(1.6);
    }
    expect(new Set(sys.peds.map((p) => `${p.loop.cx},${p.loop.cz}`)).size).toBe(16);
  });
  it('walk the loop at walking speed and stay on the sidewalk', () => {
    const { sys } = setup();
    const p = sys.peds[0]!;
    const before = { x: p.x, z: p.z };
    run(sys, 5);
    expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeGreaterThan(1);
    for (const q of sys.peds) {
      const s = nearestOnLoop(q.loop, q.x, q.z);
      const pt = loopPoint(q.loop, s);
      expect(Math.hypot(q.x - pt.x, q.z - pt.z)).toBeLessThan(1);
    }
  });
  it('idle: some stop for 2-5 s, then walk again', () => {
    const { sys } = setup();
    let sawIdle = false;
    for (let i = 0; i < 60 * 120; i++) {
      sys.update(1 / 60, quiet);
      if (sys.peds.some((p) => p.state === 'idle')) sawIdle = true;
    }
    expect(sawIdle).toBe(true);
  });
  it('flee from a horn within 14 m, not beyond', () => {
    const { sys, bus } = setup();
    const p = sys.peds[0]!;
    const far = sys.peds.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 40)!;
    bus.emit('horn:honked', { x: p.x + 10, z: p.z, source: 'player' });
    sys.update(1 / 60, quiet);
    expect(p.state).toBe('flee');
    expect(far.state).not.toBe('flee');
    run(sys, 3);
    expect(p.state).not.toBe('flee');
  });
  it('flee from a fast vehicle heading at them', () => {
    const { sys } = setup();
    const p = sys.peds[0]!;
    const threat: Threat = { x: p.x - 8, z: p.z, vx: 12, vz: 0, speed: 12 };
    sys.update(1 / 60, { ...quiet, threats: [threat] });
    expect(p.state).toBe('flee');
    // runs sideways: mostly along z, not along the car's path
    expect(Math.abs(p.fleeZ)).toBeGreaterThan(0.9);
  });
  it('knocked down above 3.5 m/s, lies 3.5 s, gets up and walks back', () => {
    const { sys, bus } = setup();
    const hits: number[] = [];
    bus.on('ped:knocked', (e) => hits.push(e.speed));
    const p = sys.peds[0]!;
    const hitter = (speed: number): Hitter => ({
      x: p.x - 1,
      z: p.z,
      h: Math.PI / 2,
      speed,
      radius: 0.9,
      offsets: [0],
    });
    sys.update(1 / 60, { ...quiet, hitter: hitter(3) });
    expect(p.state).not.toBe('down'); // too slow: just pushed
    sys.update(1 / 60, { ...quiet, hitter: hitter(8) });
    expect(p.state).toBe('down');
    expect(hits).toEqual([8]);
    run(sys, 0.5);
    expect(p.fall).toBe(1);
    run(sys, 3.4);
    expect(p.state).toBe('down'); // still lying (0.35 + 3.5 s)
    run(sys, 1.5);
    expect(p.state).not.toBe('down');
    run(sys, 30);
    const pt = loopPoint(p.loop, nearestOnLoop(p.loop, p.x, p.z));
    expect(Math.hypot(p.x - pt.x, p.z - pt.z)).toBeLessThan(1);
  });
  it('the player on foot gently pushes them aside', () => {
    const { sys } = setup();
    const p = sys.peds[0]!;
    p.state = 'idle';
    p.timer = 100;
    const foot = { x: p.x - 0.3, z: p.z, radius: 0.4 };
    const before = p.x;
    sys.update(1 / 60, { ...quiet, foot });
    expect(p.x).toBeGreaterThan(before);
  });
});

describe('Game integration', () => {
  const idle: PlayerInput = {
    drive: { steer: 0, thr: false, brk: false, hb: false },
    run: false,
    enter: false,
    horn: false,
    camYaw: 0,
  };
  it('traffic can see pedestrians as obstacles; the player horn scares them', () => {
    const g = new Game();
    expect(g.peds.peds).toHaveLength(44);
    const p = g.peds.peds[0]!;
    g.fleet.items[0]!.system.teleport({ x: p.x + 5, z: p.z, h: 0 });
    g.step(1 / 60, { ...idle, horn: true });
    g.step(1 / 60, idle);
    expect(p.state).toBe('flee');
    g.dispose();
  });
});
