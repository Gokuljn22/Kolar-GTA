import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { mulberry32 } from '../src/core/rng';
import type { GameEvents } from '../src/core/missionTypes';
import type { Aabb, TownDef } from '../src/core/townTypes';
import type { Obstacle, TrafficDef } from '../src/core/trafficTypes';
import townJson from '../src/data/town.json';
import trafficJson from '../src/data/traffic.json';
import { CowSystem } from '../src/systems/CowSystem';
import { fleeTarget } from '../src/systems/traffic/cowRules';
import { nearestAhead, targetSpeed } from '../src/systems/traffic/following';
import { buildLanes, laneToWorld, project } from '../src/systems/traffic/lanes';
import { fillAabbs } from '../src/systems/traffic/obstacles';
import { TrafficSystem } from '../src/systems/TrafficSystem';

const town = townJson as TownDef;
const def = trafficJson as TrafficDef;
const lanes = buildLanes(town.roads, def.laneOffset, def.highwayLaneOffset);
const still = { x: 0, z: 0, speed: 0 };

describe('lanes (keep left)', () => {
  const at = (axis: 'x' | 'z', dir: 1 | -1, fixed: number) =>
    lanes.town.find((l) => l.axis === axis && l.dir === dir && l.fixed === fixed);

  it('places lanes on the correct side of each road', () => {
    expect(lanes.town).toHaveLength(20);
    expect(at('z', 1, 3)).toBeDefined(); // +z at x = road + 3
    expect(at('z', -1, -3)).toBeDefined(); // -z at x = road - 3
    expect(at('x', 1, -3)).toBeDefined(); // +x at z = road - 3
    expect(at('x', -1, 3)).toBeDefined(); // -x at z = road + 3
  });
  it('highway lanes are z=-219.5 (+x) and z=-210.5 (-x)', () => {
    const [plusX, minusX] = lanes.highway;
    expect(plusX).toMatchObject({ axis: 'x', dir: 1, fixed: -219.5 });
    expect(minusX).toMatchObject({ axis: 'x', dir: -1, fixed: -210.5 });
  });
  it('headings: +z=0, +x=90deg', () => {
    expect(at('z', 1, 3)?.heading).toBe(0);
    expect(at('x', 1, -3)?.heading).toBeCloseTo(Math.PI / 2);
  });
  it('project and laneToWorld agree', () => {
    for (const lane of lanes.town.slice(0, 8)) {
      const p = laneToWorld(lane, 40);
      const r = project(lane, p.x, p.z);
      expect(r.s).toBeCloseTo(40);
      expect(r.lat).toBeCloseTo(0);
    }
  });
});

describe('following rules', () => {
  const lane = lanes.town.find((l) => l.axis === 'z' && l.dir === 1 && l.fixed === 3)!;
  const car = (x: number, z: number): Obstacle => ({ x, z, halfX: 1, halfZ: 2, kind: 'vehicle' });
  const f = def.follow;

  it('target speed: stop inside the gap, cruise when far', () => {
    expect(targetSpeed(1, 10, f)).toBe(0);
    expect(targetSpeed(1000, 10, f)).toBe(10);
    expect(targetSpeed(f.stopGap + 6, 10, f)).toBeCloseTo(6 / f.headway);
  });
  it('sees only obstacles ahead in its own lane', () => {
    const s = project(lane, 3, 0).s;
    const ahead = nearestAhead(lane, s, 2, 1, [car(3, 20)], null, f, false);
    expect(ahead?.gap).toBeCloseTo(20 - 2 - 2);
    expect(nearestAhead(lane, s, 2, 1, [car(3, -20)], null, f, false)).toBeNull(); // behind
    expect(nearestAhead(lane, s, 2, 1, [car(-3, 20)], null, f, false)).toBeNull(); // other lane
    expect(nearestAhead(lane, s, 2, 1, [car(3, 20)], null, f, true)).toBeNull(); // ghosting
  });
});

describe('TrafficSystem', () => {
  const make = (bus = new EventBus<GameEvents>(), cows: readonly Obstacle[] = []) =>
    new TrafficSystem(def, lanes, bus, cows, [town.start], mulberry32(def.seed));

  it('spawns 13 town vehicles and 5 highway trucks', () => {
    const t = make();
    expect(t.vehicles.filter((v) => v.spec.route === 'town')).toHaveLength(13);
    const trucks = t.vehicles.filter((v) => v.kindId === 'truck');
    expect(trucks).toHaveLength(5);
    expect(trucks.every((v) => v.lane.fixed === -219.5 || v.lane.fixed === -210.5)).toBe(true);
  });
  it('stays in its lane while driving and wraps', () => {
    const t = make();
    for (let i = 0; i < 60 * 60; i++) t.update(1 / 60, still);
    for (const v of t.vehicles) {
      const across = v.lane.axis === 'x' ? v.z : v.x;
      expect(across).toBeCloseTo(v.lane.fixed);
      expect(v.s).toBeGreaterThanOrEqual(0);
      expect(v.s).toBeLessThanOrEqual(v.lane.length);
    }
  });
  it('stops for the player and honks after 2 s', () => {
    const bus = new EventBus<GameEvents>();
    const honks: number[] = [];
    bus.on('horn:honked', (e) => e.source === 'traffic' && honks.push(1));
    const t = make(bus);
    const v = t.vehicles[0]!;
    const ahead = laneToWorld(v.lane, Math.min(v.s + 15, v.lane.length - 1));
    const blocker = { x: ahead.x, z: ahead.z, speed: 0 };
    for (let i = 0; i < 60 * 12; i++) t.update(1 / 60, blocker);
    expect(v.speed).toBeLessThan(def.follow.stoppedSpeed);
    expect(honks.length).toBeGreaterThan(0);
  });
});

describe('cows', () => {
  const statics: Aabb[] = [];
  const spot = { axis: 'z' as const, roadCenter: 0 };

  it('flee sideways 5 m, away from the player', () => {
    expect(fleeTarget(spot, 3, 30, 3, 20, def.cows, statics)).toEqual({ x: 8, z: 30 });
    expect(fleeTarget(spot, 3, 30, 9, 30, def.cows, statics)).toEqual({ x: -2, z: 30 });
  });
  it('shortens the walk near a wall and tries the other side if blocked', () => {
    const wall: Aabb = { minX: 6.5, maxX: 50, minZ: 0, maxZ: 100 };
    const t = fleeTarget(spot, 3, 30, 3, 20, def.cows, [wall]);
    expect(t!.x).toBeLessThan(6.5 - def.cows.halfSize);
    const boxed: Aabb[] = [
      { minX: 3.5, maxX: 50, minZ: 0, maxZ: 100 },
      { minX: -50, maxX: 2.5, minZ: 0, maxZ: 100 },
    ];
    expect(fleeTarget(spot, 3, 30, 3, 20, def.cows, boxed)).toBeNull();
  });
  it('honk moves cows within 16 m by 5 m, others stay', () => {
    const bus = new EventBus<GameEvents>();
    const sys = new CowSystem(def.cows, bus, statics, mulberry32(1));
    const near = sys.cows[0]!; // (3, 30)
    const far = sys.cows[1]!; // (-83, -100)
    bus.emit('horn:honked', { x: 3, z: 20, source: 'player' });
    for (let i = 0; i < 60 * 5; i++) sys.update(1 / 60, { x: 3, z: 20, speed: 0 });
    expect(Math.hypot(near.x - 3, near.z - 30)).toBeCloseTo(def.cows.fleeDistance);
    expect(far.x).toBe(-83);
    bus.emit('horn:honked', { x: 3, z: 20, source: 'traffic' });
    expect(sys.cows[2]!.walking).toBe(false);
  });
  it('fillAabbs reuses boxes', () => {
    const out: Aabb[] = [];
    const o: Obstacle = { x: 1, z: 2, halfX: 1, halfZ: 1, kind: 'cow' };
    fillAabbs([o], out);
    const first = out[0];
    o.x = 5;
    fillAabbs([o], out);
    expect(out[0]).toBe(first);
    expect(out[0]!.minX).toBe(4);
  });
});
