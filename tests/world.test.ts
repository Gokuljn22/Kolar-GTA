import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import { MINIMAP_DEF, buildMinimapModel, buildMinimapWorld } from '../src/app/minimap';
import type { Aabb } from '../src/core/townTypes';
import { circleVsAabb, collideVehicle, pushOutCircle } from '../src/systems/collision';
import { CollisionGrid } from '../src/systems/collisionGrid';
import { clampToCircle, scaleFor, toMap, type MapView } from '../src/ui/minimapMath';
import { formatDebug } from '../src/ui/format';

const lake = DEFS.town.lake;

describe('lake', () => {
  it('sits west of town at (-248, 40) with radius 38', () => {
    expect(lake).toMatchObject({ x: -248, z: 40, radius: 38 });
    expect(lake.x + lake.bundOuter).toBeLessThan(-DEFS.town.roads.extent);
  });
  it('is a single round collider in the town', () => {
    const game = new Game();
    const round = game.town.colliders.filter((c) => c.round);
    expect(round).toHaveLength(1);
    const c = round[0]!;
    expect((c.minX + c.maxX) / 2).toBe(lake.x);
    expect((c.maxX - c.minX) / 2).toBe(lake.bundOuter);
    game.dispose();
  });
  it('round collider: pushes out radially and treats the corners of its box as free', () => {
    const disc: Aabb = { minX: -10, maxX: 10, minZ: -10, maxZ: 10, round: true };
    const hit = circleVsAabb(11, 0, 2, disc);
    expect(hit?.nx).toBeCloseTo(1);
    expect(hit?.depth).toBeCloseTo(1);
    expect(circleVsAabb(9.5, 9.5, 1, disc)).toBeNull(); // box corner, outside the disc
    const person = { x: 5, z: 0 };
    pushOutCircle(person, 0.4, [[disc]]);
    expect(Math.hypot(person.x, person.z)).toBeCloseTo(10.4);
  });
  it('a vehicle driving into the lake bounces off the wall', () => {
    const game = new Game();
    const s = {
      x: lake.x + lake.bundOuter + 3,
      z: lake.z,
      h: -Math.PI / 2,
      vx: -15,
      vz: 0,
      steer: 0,
    };
    let impact = 0;
    for (let i = 0; i < 60; i++) {
      s.x += s.vx / 60;
      impact = Math.max(
        impact,
        collideVehicle(s, DEFS.vehicles.tractor!.collision, game.town.colliders),
      );
    }
    expect(impact).toBeGreaterThan(5);
    expect(Math.hypot(s.x - lake.x, s.z - lake.z)).toBeGreaterThan(lake.bundOuter);
    game.dispose();
  });
  it('has a Kannada + English lake sign', () => {
    const sign = DEFS.town.signs.find((s) => s.lines.includes('AVANI LAKE'));
    expect(sign?.lines[0]).toBe('ಕೆರೆ');
  });
});

describe('clouds', () => {
  it('are configured to drift, with grey rain colour', () => {
    const c = DEFS.env.clouds;
    expect(c.count).toBeGreaterThan(5);
    expect(c.speed[0]).toBeGreaterThan(0);
    expect(c.rain).not.toBe(c.day);
  });
});

describe('minimap maths', () => {
  const view: MapView = { x: 100, z: 50, h: 0, scale: 0.5, cx: 85, cy: 85 };
  it('player is at the centre', () => {
    expect(toMap(view, 100, 50)).toEqual({ u: 85, v: 85 });
  });
  it('facing +z: ahead is up, +x (the left side) is on the left', () => {
    const ahead = toMap(view, 100, 70);
    expect(ahead.u).toBeCloseTo(85);
    expect(ahead.v).toBeCloseTo(75);
    const left = toMap(view, 110, 50);
    expect(left.u).toBeCloseTo(80);
    expect(left.v).toBeCloseTo(85);
  });
  it('rotates with the heading: facing +x, a point ahead is still up', () => {
    const east: MapView = { ...view, h: Math.PI / 2 };
    const ahead = toMap(east, 120, 50);
    expect(ahead.u).toBeCloseTo(85);
    expect(ahead.v).toBeCloseTo(75);
    const left = toMap(east, 100, 40); // left of an east-facing player is -z
    expect(left.u).toBeLessThan(85);
  });
  it('keeps far targets on the edge', () => {
    const near = clampToCircle(90, 80, 85, 85, 70);
    expect(near.clamped).toBe(false);
    const far = clampToCircle(285, 85, 85, 85, 70);
    expect(far.clamped).toBe(true);
    expect(far.u).toBeCloseTo(155);
    expect(far.v).toBeCloseTo(85);
    expect(scaleFor(MINIMAP_DEF.size, MINIMAP_DEF.range)).toBeCloseTo(85 / 140);
  });
  it('is a 170 px map with the four landmark colours', () => {
    expect(MINIMAP_DEF.size).toBe(170);
    expect(MINIMAP_DEF.landmarks).toEqual({
      market: '#e53935',
      busStand: '#1e88e5',
      temple: '#fb8c00',
      dhaba: '#000000',
    });
    expect(buildMinimapWorld().landmarks).toHaveLength(4);
  });
  it('model has player, police, parked vehicles and the target', () => {
    const game = new Game();
    const m = buildMinimapModel(game, 1.5);
    expect(m.police).toHaveLength(3);
    expect(m.parked).toHaveLength(2); // moped and car; the auto is being driven
    expect(m.target.color).toBe(DEFS.mission.pickup.color);
    expect(m.player.h).toBeCloseTo(Math.PI / 2);
    game.dispose();
  });
});

describe('debug overlay text', () => {
  it('formats fps, draw calls and triangles', () => {
    expect(formatDebug(59.6, 123, 45678)).toBe('FPS 60  |  draw calls 123  |  triangles 45.7k');
    expect(formatDebug(30, 5, 900)).toBe('FPS 30  |  draw calls 5  |  triangles 900');
  });
});

describe('long run', () => {
  const idle: PlayerInput = {
    drive: { steer: 0, thr: false, brk: false, hb: true },
    run: false,
    enter: false,
    horn: false,
    camYaw: 0,
  };
  it(
    'two simulated minutes with rain and heat stay finite and in budget',
    { timeout: 30000 },
    () => {
      const game = new Game();
      game.bus.emit('weather:rain', { raining: true });
      game.bus.emit('police:rammed', { x: 0, z: 0 });
      const t0 = performance.now();
      for (let i = 0; i < 60 * 120; i++) game.step(1 / 60, idle);
      const ms = performance.now() - t0;
      const finite = (n: number) => Number.isFinite(n);
      expect(game.peds.peds.every((p) => finite(p.x) && finite(p.z))).toBe(true);
      expect(game.traffic.vehicles.every((v) => finite(v.x) && finite(v.z))).toBe(true);
      expect(game.police.cars.every((c) => finite(c.system.current().x))).toBe(true);
      // 7200 steps of everything. A step must be far below the 16.7 ms frame budget.
      expect(ms / 7200).toBeLessThan(3);
      game.dispose();
    },
  );
});

describe('collision grid', () => {
  it('returns only boxes near a point, including ones that span several cells', () => {
    const near: Aabb = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
    const far: Aabb = { minX: 500, maxX: 502, minZ: 500, maxZ: 502 };
    const wide: Aabb = { minX: -100, maxX: 100, minZ: 40, maxZ: 42 };
    const grid = new CollisionGrid([near, far, wide], 16);
    const list = grid.near(1, 1, 0.5);
    expect(list).toContain(near);
    expect(list).not.toContain(far);
    expect(grid.near(60, 41, 0.5)).toContain(wide);
    expect(grid.near(-300, -300, 1)).toHaveLength(0);
  });
});
