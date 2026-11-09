import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import { EventBus } from '../src/core/EventBus';
import type { GameEvents } from '../src/core/missionTypes';
import type { Obstacle } from '../src/core/trafficTypes';
import { HeatSystem } from '../src/systems/HeatSystem';
import { aheadGap, speedInput, steerToward } from '../src/systems/police/ai';
import { bfs, laneWaypoint, nearestNode, neighbours, nodePos } from '../src/systems/roads/graph';
import { cycleLength, phaseAt } from '../src/systems/signals/cycle';
import { SignalSystem, junctionsOf } from '../src/systems/SignalSystem';
import { buildLanes } from '../src/systems/traffic/lanes';
import { generateTown } from '../src/systems/town/layout';

const cycle = DEFS.signals.cycle;
const graph = { lines: DEFS.town.roads.lines };

describe('signal cycle', () => {
  it('is 18 s: z green 7, yellow 2, x green 7, yellow 2', () => {
    expect(cycleLength(cycle)).toBe(18);
    expect(phaseAt(cycle, 0, 0)).toEqual({ z: 'green', x: 'red' });
    expect(phaseAt(cycle, 6.9, 0)).toEqual({ z: 'green', x: 'red' });
    expect(phaseAt(cycle, 7.5, 0)).toEqual({ z: 'yellow', x: 'red' });
    expect(phaseAt(cycle, 9.5, 0)).toEqual({ z: 'red', x: 'green' });
    expect(phaseAt(cycle, 16.5, 0)).toEqual({ z: 'red', x: 'yellow' });
    expect(phaseAt(cycle, 18, 0)).toEqual({ z: 'green', x: 'red' });
  });
  it('a junction offset shifts its cycle, and both axes are never green together', () => {
    expect(phaseAt(cycle, 0, 9).x).toBe('green');
    for (let t = 0; t < 36; t += 0.25) {
      const p = phaseAt(cycle, t, 5);
      expect(p.z === 'green' && p.x === 'green').toBe(false);
    }
  });
  it('has 9 junctions where roads -80, 0, 80 meet', () => {
    const js = junctionsOf(DEFS.signals);
    expect(js).toHaveLength(9);
    expect(js.filter((j) => j.x === 0 && j.z === 0)).toHaveLength(1);
    expect(new Set(js.map((j) => j.offset)).size).toBeGreaterThan(1);
  });
});

describe('town signals', () => {
  const town = generateTown(DEFS.town, DEFS.signals);
  it('4 poles per junction and zebra crossings', () => {
    expect(town.signalPoles).toHaveLength(36);
    const stripes = town.parts.filter(
      (p) => p.color === DEFS.signals.zebra.color && p.h === DEFS.signals.zebra.thickness,
    );
    expect(stripes).toHaveLength(9 * 4 * DEFS.signals.zebra.stripes);
  });
  it('keeps solid parts off the roads', () => {
    const half = DEFS.town.roads.width / 2;
    const onRoad = town.colliders.filter((c) =>
      DEFS.town.roads.lines.some(
        (l) =>
          (c.minX < l + half && c.maxX > l - half && c.minZ < 170 && c.maxZ > -170) ||
          (c.minZ < l + half && c.maxZ > l - half && c.minX < 170 && c.maxX > -170),
      ),
    );
    expect(onRoad).toEqual([]);
  });
});

describe('SignalSystem', () => {
  const bus = new EventBus<GameEvents>();
  const lanes = buildLanes(
    DEFS.town.roads,
    DEFS.traffic.laneOffset,
    DEFS.traffic.highwayLaneOffset,
  );
  const sys = new SignalSystem(
    { ...DEFS.signals, offsets: DEFS.signals.offsets.map(() => 0) },
    bus,
  );
  // Lane x = 3 going +z; the signalled junction ahead is at z = 0 on road x = 0.
  const lane = lanes.town.find((l) => l.axis === 'z' && l.dir === 1 && l.fixed === 3)!;
  const sAtZ = (z: number) => z - lane.from;

  it('stops traffic for red, with the gap measured to the stop line', () => {
    sys.update(10); // t = 10 -> z axis red
    const gap = sys.stopGap(lane, sAtZ(-30), 2, 10, 8);
    expect(gap).toBeCloseTo(-12 - (-30 + 2), 5); // line at z = -12, front at z = -28
    expect(sys.stopGap(lane, sAtZ(-30), 2, 10, 8)).toBeGreaterThan(0);
  });
  it('lets traffic that is already past the line, or far away, go', () => {
    expect(sys.stopGap(lane, sAtZ(-5), 2, 10, 8)).toBeNull();
    expect(sys.stopGap(lane, sAtZ(-150), 2, 10, 8)).toBeNull();
  });
  it('goes through yellow when very close or unable to stop, stops when it can', () => {
    const y = new SignalSystem(
      { ...DEFS.signals, offsets: DEFS.signals.offsets.map(() => 0) },
      bus,
    );
    y.update(8); // z yellow
    expect(y.stopGap(lane, sAtZ(-18.5), 2, 10, 8)).toBeNull(); // 4.5 m from the line
    expect(y.stopGap(lane, sAtZ(-30), 2, 5, 8)).not.toBeNull(); // far enough to stop
    expect(y.stopGap(lane, sAtZ(-30), 2, 25, 8)).toBeNull(); // 25 m/s cannot stop in 16 m
  });
  it('green does not stop anyone', () => {
    const g = new SignalSystem(
      { ...DEFS.signals, offsets: DEFS.signals.offsets.map(() => 0) },
      bus,
    );
    expect(g.stopGap(lane, sAtZ(-30), 2, 10, 8)).toBeNull();
  });
  it('flags a red-light runner once', () => {
    const b = new EventBus<GameEvents>();
    const runs: number[] = [];
    b.on('signal:redLightRun', () => runs.push(1));
    const s = new SignalSystem({ ...DEFS.signals, offsets: DEFS.signals.offsets.map(() => 0) }, b);
    s.update(10); // z red, x green
    s.watchRunner(0, -8, 0, -5, 0); // heading +z into the junction on red
    s.watchRunner(0, -5, 0, -4, 0); // already inside
    expect(runs).toHaveLength(1);
    s.watchRunner(-8, 0, -5, 0, Math.PI / 2); // x travel on green: fine
    expect(runs).toHaveLength(1);
  });
});

describe('traffic obeys signals', () => {
  it('a car approaching a red light stops before the line', () => {
    const g = new Game();
    // Put the player far away; run until some car has stopped for a red.
    g.fleet.items[0]!.system.teleport({ x: 150, z: 150, h: 0 });
    let stopped = false;
    for (let i = 0; i < 60 * 120 && !stopped; i++) {
      g.step(1 / 60, {
        drive: { steer: 0, thr: false, brk: false, hb: true },
        run: false,
        enter: false,
        horn: false,
        camYaw: 0,
      });
      stopped = g.traffic.vehicles.some((v) => {
        if (v.spec.route !== 'town' || v.speed > 0.1) return false;
        const stop = g.signals.stopGap(v.lane, v.s, v.spec.length / 2, 0, v.spec.decel);
        return stop !== null && stop < 6;
      });
    }
    expect(stopped).toBe(true);
    g.dispose();
  });
});

describe('road graph', () => {
  it('has 25 nodes; BFS finds shortest grid paths', () => {
    const a = nearestNode(graph, -158, -161);
    const b = nearestNode(graph, 158, 161);
    expect(nodePos(graph, a)).toEqual({ x: -160, z: -160 });
    const path = bfs(graph, a, b);
    expect(path).toHaveLength(9); // 4 + 4 steps + start
    expect(path[0]).toBe(a);
    expect(path[8]).toBe(b);
    expect(neighbours(graph, nearestNode(graph, 0, 0))).toHaveLength(4);
    expect(neighbours(graph, a)).toHaveLength(2);
    expect(bfs(graph, a, a)).toEqual([a]);
  });
  it('lane waypoints keep left', () => {
    const o = nearestNode(graph, 0, 0);
    const north = nearestNode(graph, 0, 80);
    expect(laneWaypoint(graph, o, north, 3)).toEqual({ x: 3, z: 80 }); // +z lane is at x +3
    const east = nearestNode(graph, 80, 0);
    expect(laneWaypoint(graph, o, east, 3)).toEqual({ x: 80, z: -3 }); // +x lane is at z -3
  });
});

describe('police AI helpers', () => {
  it('steers toward the target (+1 = left = heading increases)', () => {
    expect(steerToward(0, 0, 0, 10, 0, 2)).toBe(1); // target at +x, facing +z: turn left
    expect(steerToward(0, 0, 0, -10, 0, 2)).toBe(-1);
    expect(steerToward(0, 0, 0, 0, 10, 2)).toBeCloseTo(0);
  });
  it('holds speed with throttle and brake', () => {
    expect(speedInput(5, 10)).toEqual({ thr: true, brk: false });
    expect(speedInput(15, 10)).toEqual({ thr: false, brk: true });
    expect(speedInput(10, 10)).toEqual({ thr: false, brk: false });
  });
  it('sees obstacles straight ahead only', () => {
    const o = (x: number, z: number): Obstacle => ({ x, z, halfX: 1, halfZ: 1, kind: 'vehicle' });
    expect(aheadGap(0, 0, 0, 2, 1, [o(0, 20)], 40, 0.4, null)).toBeCloseTo(17);
    expect(aheadGap(0, 0, 0, 2, 1, [o(10, 20)], 40, 0.4, null)).toBeNull();
    expect(aheadGap(0, 0, 0, 2, 1, [o(0, -20)], 40, 0.4, null)).toBeNull();
  });
});

describe('HeatSystem', () => {
  const make = (nearest: number) => {
    const bus = new EventBus<GameEvents>();
    const events: string[] = [];
    bus.on('heat:changed', (e) => events.push(e.name));
    const fines: number[] = [];
    bus.on('police:caught', (e) => fines.push(e.fine));
    const heat = new HeatSystem(DEFS.heat, bus, () => nearest);
    return { bus, heat, events, fines };
  };
  const still = { x: 0, z: 0, speed: 0 };

  it('names the levels', () => {
    expect(DEFS.heat.names).toEqual([
      'Clear',
      'Whistle',
      'Fine',
      'Checkpoint',
      'Chase',
      'Full alert',
    ]);
  });
  it('+1 for a pedestrian, +2 with police within 50 m', () => {
    const far = make(100);
    far.bus.emit('ped:knocked', { x: 0, z: 0, speed: 8 });
    expect(far.heat.heat).toBe(1);
    const near = make(30);
    near.bus.emit('ped:knocked', { x: 0, z: 0, speed: 8 });
    expect(near.heat.heat).toBe(2);
    expect(near.heat.name).toBe('Fine');
  });
  it('+1 for ramming police; red light only counts with police within 45 m', () => {
    const a = make(30);
    a.bus.emit('police:rammed', { x: 0, z: 0 });
    a.bus.emit('signal:redLightRun', { x: 0, z: 0 });
    expect(a.heat.heat).toBe(2);
    const b = make(60);
    b.bus.emit('signal:redLightRun', { x: 0, z: 0 });
    expect(b.heat.heat).toBe(0);
  });
  it('caps at 5', () => {
    const h = make(10);
    for (let i = 0; i < 10; i++) h.bus.emit('police:rammed', { x: 0, z: 0 });
    expect(h.heat.heat).toBe(5);
    expect(h.heat.name).toBe('Full alert');
  });
  it('drops one level after 10 s with no police within 70 m', () => {
    const h = make(200);
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    for (let i = 0; i < 60 * 9.5; i++) h.heat.update(1 / 60, { ...still, speed: 10 }, 200);
    expect(h.heat.heat).toBe(2);
    for (let i = 0; i < 60; i++) h.heat.update(1 / 60, { ...still, speed: 10 }, 200);
    expect(h.heat.heat).toBe(1);
  });
  it('does not drop while police stay within 70 m', () => {
    const h = make(60);
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    for (let i = 0; i < 60 * 30; i++) h.heat.update(1 / 60, { ...still, speed: 10 }, 60);
    expect(h.heat.heat).toBe(1);
  });
  it('caught: police within 5.5 m, slower than 2.5 m/s, for 2.5 s -> fine 150 x heat', () => {
    const h = make(3);
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    for (let i = 0; i < 60 * 2.4; i++) h.heat.update(1 / 60, still, 3);
    expect(h.fines).toEqual([]);
    for (let i = 0; i < 60; i++) h.heat.update(1 / 60, still, 3);
    expect(h.fines).toEqual([450]);
    expect(h.heat.heat).toBe(0);
  });
  it('moving away resets the arrest timer', () => {
    const h = make(3);
    h.bus.emit('police:rammed', { x: 0, z: 0 });
    for (let i = 0; i < 60 * 2; i++) h.heat.update(1 / 60, still, 3);
    h.heat.update(1 / 60, { ...still, speed: 10 }, 3);
    for (let i = 0; i < 60 * 2; i++) h.heat.update(1 / 60, still, 3);
    expect(h.fines).toEqual([]);
  });
});

describe('PoliceSystem in the game', () => {
  const idle: PlayerInput = {
    drive: { steer: 0, thr: false, brk: false, hb: true },
    run: false,
    enter: false,
    horn: false,
    camYaw: 0,
  };
  it('3 police cars patrol, far from the start', () => {
    const g = new Game();
    expect(g.police.cars).toHaveLength(3);
    for (const c of g.police.cars) {
      const p = c.system.current();
      expect(Math.hypot(p.x - g.town.start.x, p.z - g.town.start.z)).toBeGreaterThanOrEqual(40);
      expect(c.chasing).toBe(false);
    }
    const before = g.police.cars.map((c) => c.system.current());
    for (let i = 0; i < 60 * 10; i++) g.step(1 / 60, idle);
    const moved = g.police.cars.some(
      (c, i) =>
        Math.hypot(c.system.current().x - before[i]!.x, c.system.current().z - before[i]!.z) > 20,
    );
    expect(moved).toBe(true);
    g.dispose();
  });
  it('chasers by heat: 1, 1, 2, 2, 3; they close in on the player', () => {
    expect(DEFS.heat.chasers).toEqual([0, 1, 1, 2, 2, 3]);
    const g = new Game();
    g.bus.emit('police:rammed', { x: 0, z: 0 });
    g.bus.emit('police:rammed', { x: 0, z: 0 });
    g.bus.emit('police:rammed', { x: 0, z: 0 });
    g.step(1 / 60, idle);
    expect(g.police.cars.filter((c) => c.chasing)).toHaveLength(2);
    const me = g.player.sample();
    const start = g.police.nearestDistance(me.x, me.z);
    for (let i = 0; i < 60 * 25; i++) g.step(1 / 60, idle);
    expect(g.police.nearestDistance(me.x, me.z)).toBeLessThan(Math.min(start, 40));
    g.dispose();
  });
  it('catching a stopped player fines them and ends the chase', () => {
    const g = new Game();
    // Start 40 m ahead of a patrol car on its own road, so heat cannot fade before they meet.
    const p = g.police.cars[0]!.system.current();
    const sign =
      Math.abs(p.x + Math.sin(p.h) * 40) < 150 && Math.abs(p.z + Math.cos(p.h) * 40) < 150 ? 1 : -1;
    g.fleet.items[0]!.system.teleport({
      x: p.x + Math.sin(p.h) * 40 * sign,
      z: p.z + Math.cos(p.h) * 40 * sign,
      h: p.h,
    });
    g.bus.emit('police:rammed', { x: 0, z: 0 });
    let caught = 0;
    g.bus.on('police:caught', () => caught++);
    for (let i = 0; i < 60 * 120 && caught === 0; i++) g.step(1 / 60, idle);
    expect(caught).toBe(1);
    expect(g.heat.heat).toBe(0);
    g.step(1 / 60, idle);
    expect(g.police.cars.every((c) => !c.chasing)).toBe(true);
    g.dispose();
  });
});
