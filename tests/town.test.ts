import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import type { Aabb, TownDef } from '../src/core/townTypes';
import townJson from '../src/data/town.json';
import auto from '../src/data/vehicles/auto.json';
import { circleVsAabb, collideVehicle } from '../src/systems/collision';
import { blockCenters, generateTown } from '../src/systems/town/layout';

const def = townJson as TownDef;
const town = generateTown(def);

const overlaps = (a: Aabb, b: Aabb): boolean =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

describe('rng', () => {
  it('is deterministic and in [0,1)', () => {
    const a = mulberry32(5);
    const b = mulberry32(5);
    const v = a();
    expect(v).toBe(b());
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });
});

describe('town layout', () => {
  it('has 16 blocks between the 5 road lines', () => {
    expect(blockCenters(def.roads.lines)).toHaveLength(16);
  });
  it('is deterministic', () => {
    expect(generateTown(def).parts).toEqual(town.parts);
  });
  it('keeps solid things off the roads', () => {
    const r = def.roads;
    const half = r.width / 2;
    const corridors: Aabb[] = [
      ...r.lines.map((c) => ({ minX: c - half, maxX: c + half, minZ: -r.extent, maxZ: r.extent })),
      ...r.lines.map((c) => ({ minX: -r.extent, maxX: r.extent, minZ: c - half, maxZ: c + half })),
      {
        minX: -r.highway.halfLength,
        maxX: r.highway.halfLength,
        minZ: r.highway.z - r.highway.width / 2,
        maxZ: r.highway.z + r.highway.width / 2,
      },
    ];
    const bad = town.colliders.filter((c) => corridors.some((k) => overlaps(c, k)));
    expect(bad).toEqual([]);
  });
  it('starts at (-78,-3) facing +x, clear of colliders', () => {
    expect(town.start.x).toBe(-78);
    expect(town.start.z).toBe(-3);
    expect(town.start.h).toBeCloseTo(Math.PI / 2);
    const s = { x: -78, z: -3, h: town.start.h, vx: 0, vz: 0, steer: 0 };
    expect(collideVehicle(s, auto.collision, town.colliders)).toBe(0);
  });
  it('has the five landmark signs, a welcome sign and the lake sign', () => {
    expect(town.signs).toHaveLength(7);
  });
});

describe('collision', () => {
  const wall: Aabb = { minX: 0, maxX: 10, minZ: -5, maxZ: 5 };
  it('detects circle vs box and gives an outward normal', () => {
    const hit = circleVsAabb(-0.5, 0, 1, wall);
    expect(hit?.nx).toBeCloseTo(-1);
    expect(hit?.depth).toBeCloseTo(0.5);
    expect(circleVsAabb(-2, 0, 1, wall)).toBeNull();
  });
  it('pushes out when the centre is inside', () => {
    const hit = circleVsAabb(1, 0, 0.5, wall);
    expect(hit?.nx).toBe(-1);
  });
  it('bounces a car driving +x into a wall', () => {
    const s = { x: -1.2, z: 0, h: Math.PI / 2, vx: 10, vz: 0, steer: 0 };
    const impact = collideVehicle(s, auto.collision, [wall]);
    expect(impact).toBeGreaterThan(0);
    expect(s.vx).toBeLessThan(0);
    expect(s.x + auto.collision.offsets[1]! + auto.collision.radius).toBeLessThanOrEqual(0.0001);
  });
});
